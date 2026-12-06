// Loads, derives and validates the hand-authored university structure. Used by the seed, the
// contract check and tests; never imported by client components (reads files from disk).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import {
  courseFileSchema, curriculumFileSchema, electiveCategories, institutionFixtureSchema, personaFixtureSchema, semesterFor,
  validateUniversityFixtures, type CourseFixture, type CurriculumFixture, type InstitutionFixture,
} from "../../contracts/university";

export const courseIdFor = (code: string) => "wmu-course-" + code.toLowerCase();
const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, "utf8"));
const jsonFiles = (dir: string) => fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => path.join(dir, f));

export type NormalizedCourse = {
  id: string; code: string; title: string; departmentId: string; credits: number;
  lectureHours: number; tutorialHours: number; practicalHours: number; category: string;
  kind: CourseFixture["kind"]; description: string; units: { number: number; title: string; topics: string[] }[];
  experiments: string[]; outcomes: string[]; textbooks: { title: string; authors: string; publisher: string }[];
  legacyCourseId: string | null; prerequisites: string[]; contentHash: string; source: string;
};
export type CurriculumRow = { id: string; institutionId: string; regulationId: string; courseId: string; semester: number; electiveGroup: string | null; electiveGroupName: string | null };

export function normalizeCourse(c: CourseFixture, source: string, institutionPrefix = "wmu"): NormalizedCourse {
  const content = {
    code: c.code, title: c.title, departmentId: `${institutionPrefix}-${c.dept}`, credits: c.credits,
    lectureHours: c.ltp[0], tutorialHours: c.ltp[1], practicalHours: c.ltp[2], category: c.cat, kind: c.kind, description: c.desc,
    units: c.units.map((u, i) => ({ number: i + 1, ...u })), experiments: c.labs, outcomes: c.co,
    textbooks: c.books.map(([title, authors, publisher]) => ({ title, authors, publisher })), legacyCourseId: c.legacy ?? null,
    prerequisites: c.pre.map(courseIdFor),
  };
  return { id: courseIdFor(c.code), ...content, source, contentHash: createHash("sha256").update(JSON.stringify(content)).digest("hex") };
}

export function deriveRooms(institution: InstitutionFixture) {
  const rooms = institution.buildings.flatMap((b) => b.floors.flatMap((floor) =>
    Array.from({ length: b.roomsPerFloor }, (_, i) => ({
      code: `${b.code}-${floor}${String(i + 1).padStart(2, "0")}`, building: b.code, floor, kind: b.kind, capacity: b.capacity, departmentId: b.departmentId, name: null as string | null,
    }))));
  for (const r of institution.rooms) rooms.push({ ...r, name: r.name ?? null });
  return rooms.map((r) => ({ ...r, id: `${institution.institution.id}-room-${r.code.toLowerCase()}` }));
}

export function deriveSections(institution: InstitutionFixture) {
  const programmes = new Map(institution.programmes.map((p) => [p.id, p]));
  return institution.cohorts.flatMap((cohort) => {
    const intake = programmes.get(cohort.programmeId)?.annualIntake ?? 0;
    const count = Math.max(1, Math.ceil(intake / institution.sectionSize));
    const capacity = Math.ceil(intake / count);
    return Array.from({ length: count }, (_, i) => {
      const code = String.fromCharCode(65 + i);
      return { id: `${cohort.id}-${code.toLowerCase()}`, cohortId: cohort.id, code, capacity };
    });
  });
}

const semesterCreditBounds = { undergraduate: [14, 26], postgraduate: [12, 24], doctoral: [4, 20] } as const;

/** Checks course definitions and curricula against each other and the institution. */
export function validateCatalogue(institution: InstitutionFixture, courses: NormalizedCourse[], curricula: CurriculumFixture[], legacyCourseIds: Set<string>) {
  const problems: string[] = [];
  const byCode = new Map<string, NormalizedCourse>();
  const byId = new Map(courses.map((c) => [c.id, c]));
  const departments = new Set(institution.departments.map((d) => d.id));
  const programmes = new Map(institution.programmes.map((p) => [p.id, p]));
  const usedLegacy = new Set<string>();
  for (const c of courses) {
    if (byCode.has(c.code)) problems.push(`Duplicate course code ${c.code} (${c.source})`);
    byCode.set(c.code, c);
    if (!departments.has(c.departmentId)) problems.push(`${c.code}: unknown department ${c.departmentId}`);
    const expected = c.lectureHours + c.tutorialHours + c.practicalHours / 2;
    if (c.kind === "audit") { if (c.credits !== 0) problems.push(`${c.code}: audit courses carry no credits`); }
    else if (c.practicalHours % 2 !== 0 || c.credits !== expected) problems.push(`${c.code}: ${c.credits} credits does not match L-T-P ${c.lectureHours}-${c.tutorialHours}-${c.practicalHours} (expected ${expected})`);
    if ((c.kind === "theory" || c.kind === "integrated") && c.units.length < 4) problems.push(`${c.code}: ${c.kind} course needs at least 4 syllabus units`);
    if (c.kind === "integrated" && c.experiments.length < 4) problems.push(`${c.code}: integrated course needs at least 4 laboratory exercises`);
    if (c.kind === "theory" && c.practicalHours > 0) problems.push(`${c.code}: theory course has practical hours; use integrated`);
    for (const p of c.prerequisites) {
      if (p === c.id) problems.push(`${c.code}: course cannot require itself`);
      else if (!byId.has(p)) problems.push(`${c.code}: unknown prerequisite ${p}`);
    }
    if (c.legacyCourseId) {
      if (!legacyCourseIds.has(c.legacyCourseId)) problems.push(`${c.code}: unknown legacy course ${c.legacyCourseId}`);
      if (usedLegacy.has(c.legacyCourseId)) problems.push(`${c.code}: legacy course ${c.legacyCourseId} mapped twice`);
      usedLegacy.add(c.legacyCourseId);
    }
  }
  // Prerequisite cycles.
  const state = new Map<string, 1 | 2>();
  const visit = (id: string, trail: string[]): void => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) { problems.push(`Prerequisite cycle: ${[...trail, id].map((x) => byId.get(x)?.code ?? x).join(" → ")}`); return; }
    state.set(id, 1);
    for (const p of byId.get(id)?.prerequisites ?? []) if (byId.has(p)) visit(p, [...trail, id]);
    state.set(id, 2);
  };
  for (const c of courses) visit(c.id, []);

  const used = new Set<string>();
  const regulationIds = new Set<string>();
  for (const cur of curricula) {
    const reg = cur.regulation, label = `${reg.id}`;
    if (regulationIds.has(reg.id)) problems.push(`Duplicate regulation ${reg.id}`);
    regulationIds.add(reg.id);
    const programme = programmes.get(reg.programmeId);
    if (!programme) { problems.push(`${label}: unknown programme ${reg.programmeId}`); continue; }
    const placement = new Map<string, number>();
    let total = 0;
    const seenSemesters = new Set<number>();
    for (const sem of cur.semesters) {
      if (seenSemesters.has(sem.semester)) problems.push(`${label}: semester ${sem.semester} listed twice`);
      seenSemesters.add(sem.semester);
      if (sem.semester > programme.durationSemesters) problems.push(`${label}: semester ${sem.semester} exceeds programme length ${programme.durationSemesters}`);
      let credits = 0;
      const place = (code: string, elective: boolean) => {
        const course = byCode.get(code);
        if (!course) { problems.push(`${label}: semester ${sem.semester} lists unknown course ${code}`); return; }
        if (placement.has(course.id)) problems.push(`${label}: ${code} placed more than once`);
        placement.set(course.id, sem.semester);
        used.add(course.id);
        if (elective !== electiveCategories.has(course.category)) problems.push(`${label}: ${code} (${course.category}) ${elective ? "is not an elective category but is in an elective group" : "is an elective category but is placed as a core course"}`);
      };
      for (const code of sem.courses) { place(code, false); credits += byCode.get(code)?.credits ?? 0; }
      const groups = new Set<string>();
      for (const group of sem.electives) {
        if (groups.has(group.group)) problems.push(`${label}: elective group ${group.group} repeated`);
        groups.add(group.group);
        for (const code of group.options) place(code, true);
        const optionCredits = new Set(group.options.map((code) => byCode.get(code)?.credits));
        if (optionCredits.size !== 1) problems.push(`${label}: elective group ${group.group} options carry different credits`);
        credits += byCode.get(group.options[0])?.credits ?? 0;
      }
      const [low, high] = semesterCreditBounds[programme.level];
      if (credits < low || credits > high) problems.push(`${label}: semester ${sem.semester} carries ${credits} credits (expected ${low}–${high})`);
      total += credits;
    }
    if (total !== reg.totalCredits) problems.push(`${label}: semesters add up to ${total} credits but the regulation declares ${reg.totalCredits}`);
    for (const [courseId, semester] of placement) for (const p of byId.get(courseId)?.prerequisites ?? []) {
      const before = placement.get(p);
      if (before !== undefined && before >= semester) problems.push(`${label}: ${byId.get(courseId)?.code} in semester ${semester} requires ${byId.get(p)?.code}, placed in semester ${before}`);
    }
  }
  for (const c of courses) if (!used.has(c.id)) problems.push(`${c.code} is not placed in any curriculum`);
  for (const cohort of institution.cohorts) {
    const reg = curricula.find((cur) => cur.regulation.id === cohort.regulationId)?.regulation;
    if (!reg) problems.push(`Cohort ${cohort.id}: unknown regulation ${cohort.regulationId}`);
    else if (reg.programmeId !== cohort.programmeId) problems.push(`Cohort ${cohort.id}: regulation ${reg.id} belongs to another programme`);
    else if (reg.firstIntakeYear > cohort.admissionYear) problems.push(`Cohort ${cohort.id}: regulation ${reg.id} starts with the ${reg.firstIntakeYear} intake`);
  }
  for (const p of institution.programmes) if (!curricula.some((cur) => cur.regulation.programmeId === p.id)) problems.push(`Programme ${p.id} has no regulation`);
  return problems;
}

export function curriculumRows(institutionId: string, curricula: CurriculumFixture[]): CurriculumRow[] {
  return curricula.flatMap((cur) => cur.semesters.flatMap((sem) => [
    ...sem.courses.map((code) => ({ code, group: null as null | { group: string; name: string } })),
    ...sem.electives.flatMap((g) => g.options.map((code) => ({ code, group: { group: g.group, name: g.name } }))),
  ].map(({ code, group }) => ({
    id: `${cur.regulation.id}:${code.toLowerCase()}`, regulationId: cur.regulation.id, courseId: courseIdFor(code), semester: sem.semester,
    electiveGroup: group?.group ?? null, electiveGroupName: group?.name ?? null,
  })))).map((row) => ({ ...row, institutionId }));
}

/** Loads every university fixture from disk and returns the derived structure plus all problems found. */
export function loadUniversityStructure(root = path.join(process.cwd(), "fixtures")) {
  const dir = path.join(root, "university");
  const institution = institutionFixtureSchema.parse(readJson(path.join(dir, "institution.json")));
  const personas = personaFixtureSchema.parse(readJson(path.join(dir, "personas.json")));
  const fileProblems: string[] = [];
  const describe = (file: string, error: z.ZodError) => error.issues.slice(0, 5).map((i) => `${path.basename(file)} ${i.path.join(".")}: ${i.message}`);
  const courses = jsonFiles(path.join(dir, "courses")).flatMap((file) => {
    const parsed = courseFileSchema.safeParse(readJson(file));
    if (!parsed.success) { fileProblems.push(...describe(file, parsed.error)); return []; }
    return parsed.data.courses.map((c) => normalizeCourse(c, path.basename(file), institution.institution.id));
  });
  const curricula = jsonFiles(path.join(dir, "curricula")).flatMap((file) => {
    const parsed = curriculumFileSchema.safeParse(readJson(file));
    if (!parsed.success) { fileProblems.push(...describe(file, parsed.error)); return []; }
    return [parsed.data];
  });
  const legacy = readJson(path.join(root, "synthetic", "catalog.json")) as { courses: { id: string }[] };
  const rooms = deriveRooms(institution);
  const sections = deriveSections(institution);
  const problems = [
    ...fileProblems,
    ...validateUniversityFixtures(institution, personas),
    ...validateCatalogue(institution, courses, curricula, new Set(legacy.courses.map((c) => c.id))),
  ];
  const largestSection = Math.max(...sections.map((s) => s.capacity));
  if (!rooms.some((r) => r.kind === "classroom" && r.capacity >= largestSection)) problems.push(`No classroom seats the largest section (${largestSection})`);
  const roomCodes = new Set<string>();
  for (const r of rooms) { if (roomCodes.has(r.code)) problems.push(`Duplicate room code ${r.code}`); roomCodes.add(r.code); }
  const active = institution.terms.find((t) => t.status === "active");
  const cohortSemesters = active ? institution.cohorts.map((c) => ({ cohortId: c.id, semester: semesterFor(c.admissionYear, active) })) : [];
  return { institution, personas, courses, curricula, rooms, sections, cohortSemesters, problems };
}
export type UniversityStructure = ReturnType<typeof loadUniversityStructure>;
