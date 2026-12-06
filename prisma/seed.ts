import fixture from "../fixtures/synthetic/catalog.json";
import { catalogSchema } from "../src/contracts/catalog";
import { loadUniversityContent } from "../src/domain/university/content";
import { publishedRevisionChanges } from "../src/domain/university/policies";
import { loadSiteContent, siteContentContext } from "../src/domain/university/site-content";
import { curriculumRows, loadUniversityStructure } from "../src/domain/university/structure";
import { getDatabase } from "../src/services/database";
const db = getDatabase();
const day = (value: string) => new Date(value + "T00:00:00.000Z");
try {
  const data = catalogSchema.parse(fixture);
  const structure = loadUniversityStructure();
  const content = loadUniversityContent(structure.institution);
  const site = loadSiteContent(siteContentContext(structure.institution, structure, content));
  structure.problems.push(...content.problems, ...site.problems);
  if (structure.problems.length) {
    console.error(`University fixture problems (${structure.problems.length}):\n- ` + structure.problems.slice(0, 40).join("\n- "));
    throw new Error("invalid fixtures");
  }
  const { institution: university, courses, curricula, rooms, sections } = structure;
  const institutionId = university.institution.id;
  const rows = curriculumRows(institutionId, curricula);
  const stats = { coursesChanged: 0, coursesRetired: 0, contentChanged: 0, contentRetired: 0, keptPortal: 0 };
  await db.$transaction(async (tx) => {
    // Legacy demonstration catalogue used by the existing student tools.
    await tx.datasetContext.upsert({ where: { id: data.context.id }, create: data.context, update: data.context });
    for (const course of data.courses)
      await tx.course.upsert({ where: { id: course.id }, create: course, update: course });
    for (const exam of data.exams) {
      const record = { ...exam, startsAt: new Date(exam.startsAt) };
      await tx.exam.upsert({ where: { id: exam.id }, create: record, update: record });
    }

    // Institution, campus and academic organisation.
    await tx.institution.upsert({ where: { id: institutionId }, create: university.institution, update: university.institution });
    const campus = { ...university.campus, institutionId };
    await tx.campus.upsert({ where: { id: campus.id }, create: campus, update: campus });
    for (const s of university.schools) {
      const row = { ...s, institutionId };
      await tx.school.upsert({ where: { id: s.id }, create: row, update: row });
    }
    for (const d of university.departments) {
      const row = { ...d, institutionId };
      await tx.department.upsert({ where: { id: d.id }, create: row, update: row });
    }
    for (const p of university.programmes) {
      const row = { ...p, institutionId };
      await tx.programme.upsert({ where: { id: p.id }, create: row, update: row });
    }
    for (const { regulation: r } of curricula) {
      const row = { ...r, institutionId };
      await tx.regulation.upsert({ where: { id: r.id }, create: row, update: row });
    }
    for (const t of university.terms) {
      const row = { ...t, institutionId, startsOn: day(t.startsOn), endsOn: day(t.endsOn) };
      await tx.academicTerm.upsert({ where: { id: t.id }, create: row, update: row });
    }
    for (const c of university.cohorts) {
      const row = { ...c, institutionId };
      await tx.cohort.upsert({ where: { id: c.id }, create: row, update: row });
    }
    const cohortIds = university.cohorts.map((c) => c.id);
    for (const s of sections) await tx.section.upsert({ where: { id: s.id }, create: s, update: s });
    await tx.section.deleteMany({ where: { cohortId: { in: cohortIds }, id: { notIn: sections.map((s) => s.id) } } });
    for (const r of rooms) {
      const row = { ...r, institutionId, campusId: campus.id };
      await tx.room.upsert({ where: { id: r.id }, create: row, update: row });
    }
    await tx.room.deleteMany({ where: { institutionId, id: { notIn: rooms.map((r) => r.id) } } });

    // Course definitions: revision increases only when authored content changes.
    const existing = new Map((await tx.courseDefinition.findMany({ where: { institutionId }, select: { id: true, contentHash: true, revision: true } })).map((c) => [c.id, c]));
    for (const c of courses) {
      const before = existing.get(c.id);
      const changed = before !== undefined && before.contentHash !== c.contentHash;
      if (changed) stats.coursesChanged++;
      const row = {
        id: c.id, code: c.code, title: c.title, departmentId: c.departmentId, credits: c.credits, lectureHours: c.lectureHours,
        tutorialHours: c.tutorialHours, practicalHours: c.practicalHours, category: c.category, kind: c.kind, description: c.description,
        units: c.units, experiments: c.experiments, outcomes: c.outcomes, textbooks: c.textbooks, legacyCourseId: c.legacyCourseId,
        contentHash: c.contentHash, institutionId, status: "active", revision: before ? before.revision + (changed ? 1 : 0) : 1 };
      await tx.courseDefinition.upsert({ where: { id: c.id }, create: row, update: row });
    }
    const courseIds = courses.map((c) => c.id);
    const retired = await tx.courseDefinition.updateMany({ where: { institutionId, id: { notIn: courseIds }, status: { not: "retired" } }, data: { status: "retired" } });
    stats.coursesRetired = retired.count;
    await tx.coursePrerequisite.deleteMany({ where: { courseId: { in: courseIds } } });
    await tx.coursePrerequisite.createMany({ data: courses.flatMap((c) => c.prerequisites.map((requiredCourseId) => ({ courseId: c.id, requiredCourseId }))) });

    // Curriculum placement per regulation, with deterministic row ids.
    for (const row of rows) await tx.curriculumCourse.upsert({ where: { id: row.id }, create: row, update: row });
    await tx.curriculumCourse.deleteMany({ where: { institutionId, id: { notIn: rows.map((r) => r.id) } } });

    // Offices, calendar and notices. Published text is never edited silently: changed content bumps the revision.
    for (const o of content.offices) {
      const row = { ...o, institutionId };
      await tx.office.upsert({ where: { id: o.id }, create: row, update: row });
    }
    const revisionFor = (before: { contentHash: string; revision: number } | undefined, contentHash: string) => {
      if (!before) return 1;
      if (before.contentHash === contentHash) return before.revision;
      stats.contentChanged++;
      return before.revision + 1;
    };
    // Rows created or last changed in the portal (source = portal) belong to the publish workflow; the seed leaves them alone.
    const fixtureOnly = { source: "fixture" as const };
    const oldEvents = new Map((await tx.calendarEvent.findMany({ where: { institutionId }, select: { id: true, contentHash: true, revision: true, source: true } })).map((e) => [e.id, e]));
    for (const e of content.events) {
      const before = oldEvents.get(e.id);
      if (before?.source === "portal") { stats.keptPortal++; continue; }
      const row = { ...e, institutionId, startsOn: day(e.startsOn), endsOn: day(e.endsOn), revision: revisionFor(before, e.contentHash) };
      await tx.calendarEvent.upsert({ where: { id: e.id }, create: row, update: row });
    }
    const oldNotices = new Map((await tx.notice.findMany({ where: { institutionId }, select: { id: true, contentHash: true, revision: true, source: true } })).map((n) => [n.id, n]));
    for (const n of content.notices) {
      const before = oldNotices.get(n.id);
      if (before?.source === "portal") { stats.keptPortal++; continue; }
      const row = { ...n, institutionId, revision: revisionFor(before, n.contentHash) };
      await tx.notice.upsert({ where: { id: n.id }, create: row, update: row });
    }
    stats.contentRetired += (await tx.notice.updateMany({ where: { institutionId, ...fixtureOnly, id: { notIn: content.notices.map((n) => n.id) }, status: { not: "retired" } }, data: { status: "retired" } })).count;
    stats.contentRetired += (await tx.calendarEvent.updateMany({ where: { institutionId, ...fixtureOnly, id: { notIn: content.events.map((e) => e.id) }, status: { not: "retired" } }, data: { status: "retired" } })).count;

    // Policies: published revisions are a permanent record. Editing, unpublishing or removing one aborts the seed.
    const incoming = content.policies.flatMap((p) => p.revisions);
    const existingRevisions = await tx.policyRevision.findMany({ where: { policy: { institutionId } }, select: { id: true, status: true, contentHash: true, source: true } });
    const portalRevisions = new Set(existingRevisions.filter((r) => r.source === "portal").map((r) => r.id));
    const frozen = publishedRevisionChanges(existingRevisions.filter((r) => r.source === "fixture"), incoming.filter((r) => !portalRevisions.has(r.id)));
    if (frozen.length) throw new Error(["Published policy text changed:", ...frozen].join("\n- "));
    const portalPolicies = new Set((await tx.policy.findMany({ where: { institutionId, source: "portal" }, select: { id: true } })).map((p) => p.id));
    for (const { revisions, ...p } of content.policies) {
      if (portalPolicies.has(p.id)) stats.keptPortal++;
      else {
        const row = { ...p, institutionId, retiredOn: p.retiredOn ? day(p.retiredOn) : null };
        await tx.policy.upsert({ where: { id: p.id }, create: row, update: row });
      }
      for (const r of revisions) {
        if (portalRevisions.has(r.id)) { stats.keptPortal++; continue; }
        const revision = { ...r, effectiveFrom: day(r.effectiveFrom), approvedOn: r.approvedOn ? day(r.approvedOn) : null };
        await tx.policyRevision.upsert({ where: { id: r.id }, create: revision, update: revision });
      }
    }
    // Only drafts can be dropped from the fixtures.
    await tx.policyRevision.deleteMany({ where: { policy: { institutionId }, ...fixtureOnly, status: "draft", id: { notIn: incoming.map((r) => r.id) } } });

    // Pages, public profiles, facilities and admissions: changed text bumps the revision; removed items are retired.
    const byId = (rows: { id: string; contentHash: string; revision: number }[]) => new Map(rows.map((r) => [r.id, r]));
    const oldPages = byId(await tx.sitePage.findMany({ where: { institutionId }, select: { id: true, contentHash: true, revision: true } }));
    for (const p of site.pages) {
      const row = { ...p, institutionId, updatedOn: day(p.updatedOn), revision: revisionFor(oldPages.get(p.id), p.contentHash) };
      await tx.sitePage.upsert({ where: { id: p.id }, create: row, update: row });
    }
    const oldPeople = byId(await tx.personProfile.findMany({ where: { institutionId }, select: { id: true, contentHash: true, revision: true } }));
    for (const p of site.people) {
      const row = { ...p, institutionId, revision: revisionFor(oldPeople.get(p.id), p.contentHash) };
      await tx.personProfile.upsert({ where: { id: p.id }, create: row, update: row });
    }
    const oldFacilities = byId(await tx.facility.findMany({ where: { institutionId }, select: { id: true, contentHash: true, revision: true } }));
    for (const f of site.facilities) {
      const row = { ...f, institutionId, revision: revisionFor(oldFacilities.get(f.id), f.contentHash) };
      await tx.facility.upsert({ where: { id: f.id }, create: row, update: row });
    }
    const oldAdmissions = byId(await tx.programmeAdmission.findMany({ where: { institutionId }, select: { id: true, contentHash: true, revision: true } }));
    for (const { fees, ...a } of site.admissions) {
      const row = { ...a, institutionId, revision: revisionFor(oldAdmissions.get(a.id), a.contentHash) };
      await tx.programmeAdmission.upsert({ where: { id: a.id }, create: row, update: row });
      await tx.feeScheduleItem.deleteMany({ where: { admissionId: a.id } });
      await tx.feeScheduleItem.createMany({ data: fees.map((f) => ({ ...f, admissionId: a.id })) });
    }
    const retire = { status: { not: "retired" as const } };
    stats.contentRetired += (await tx.sitePage.updateMany({ where: { institutionId, id: { notIn: site.pages.map((p) => p.id) }, ...retire }, data: { status: "retired" } })).count;
    stats.contentRetired += (await tx.personProfile.updateMany({ where: { institutionId, id: { notIn: site.people.map((p) => p.id) }, ...retire }, data: { status: "retired" } })).count;
    stats.contentRetired += (await tx.facility.updateMany({ where: { institutionId, id: { notIn: site.facilities.map((f) => f.id) }, ...retire }, data: { status: "retired" } })).count;
    stats.contentRetired += (await tx.programmeAdmission.updateMany({ where: { institutionId, id: { notIn: site.admissions.map((a) => a.id) }, ...retire }, data: { status: "retired" } })).count;
  // A hosted demo database is a network round trip per row, so it gets far longer than a local one.
  }, { timeout: process.env.DEMO_SEED_REMOTE === "true" ? 1_800_000 : 120_000, maxWait: 10_000 });
  const prerequisites = courses.reduce((n, c) => n + c.prerequisites.length, 0);
  console.log(`Seeded demo catalogue (${data.courses.length} courses, ${data.exams.length} exams).`);
  console.log(`Seeded ${university.institution.name}: ${university.schools.length} schools, ${university.departments.length} departments, ${university.programmes.length} programmes, ${curricula.length} regulations, ${university.terms.length} terms, ${university.cohorts.length} intakes, ${sections.length} sections, ${rooms.length} rooms.`);
  console.log(`Course catalogue: ${courses.length} courses (${stats.coursesChanged} revised, ${stats.coursesRetired} retired), ${prerequisites} prerequisites, ${rows.length} curriculum placements.`);
  console.log(`Content: ${content.offices.length} offices, ${content.events.length} calendar entries, ${content.notices.length} notices (${stats.contentChanged} revised, ${stats.contentRetired} retired), ${content.policies.length} policies with ${content.policies.reduce((n, p) => n + p.revisions.length, 0)} revisions; ${stats.keptPortal} portal-managed items left unchanged.`);
  console.log(`Site: ${site.pages.length} pages, ${site.people.length} public profiles, ${site.facilities.length} facilities, ${site.admissions.length} admission and fee schedules. No accounts or private records.`);
} catch (error) {
  console.error("Seed failed. Check schema, migrations and fixtures.", error instanceof Error ? error.message : "");
  process.exitCode = 1;
} finally { await db.$disconnect(); }
