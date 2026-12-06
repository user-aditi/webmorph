// Public projection of the university structure. Every query selects published, non-personal fields only;
// no membership, profile, account or task data is reachable from here.
import { cache } from "react";
import { calendarCategories } from "../../contracts/content";
import { semesterFor } from "../../contracts/university";
import { getDatabase } from "../../services/database";
import { selectRevisions } from "./policies";
import { academicNow } from "../../services/clock";

/** The single demonstration institution served by the public site (server-owned, never taken from the URL). */
export const publicInstitutionId = "wmu";

const slugFor = (id: string) => id.replace(/^wmu-/, "");
const idFor = (slug: string) => /^[a-z0-9-]{1,40}$/.test(slug) ? `wmu-${slug}` : null;
export const departmentSlug = slugFor;
export const programmeSlug = slugFor;
export const courseHref = (code: string) => `/academics/courses/${code.toLowerCase()}`;
export const programmeHref = (id: string) => `/academics/programmes/${slugFor(id)}`;
export const departmentHref = (id: string) => `/departments/${slugFor(id)}`;

export const categoryLabels: Record<string, string> = {
  BSC: "Basic science", ESC: "Engineering science", HSMC: "Humanities and management", PCC: "Programme core", PEC: "Professional elective",
  OEC: "Open elective", PROJ: "Project and internship", MC: "Mandatory (non-credit)", DSC: "Discipline core", DSE: "Discipline elective",
  AEC: "Ability enhancement", SEC: "Skill enhancement", CORE: "Core", ELEC: "Elective",
};
export const kindLabels: Record<string, string> = {
  theory: "Theory", integrated: "Theory with laboratory", laboratory: "Laboratory", project: "Project", seminar: "Seminar or internship", audit: "Audit (non-credit)",
};
export const levelLabels = { undergraduate: "Undergraduate", postgraduate: "Postgraduate", doctoral: "Doctoral" } as const;

export const getActiveTerm = cache(() => getDatabase().academicTerm.findFirst({
  where: { institutionId: publicInstitutionId, status: "active" },
  select: { name: true, academicYear: true, parity: true, startsOn: true, endsOn: true },
}));

/** Active term plus the next upcoming one, for the home page. */
export const getTermSummary = cache(async () => {
  const terms = await getDatabase().academicTerm.findMany({
    where: { institutionId: publicInstitutionId, status: { in: ["active", "upcoming"] } }, orderBy: { startsOn: "asc" },
    select: { name: true, status: true, startsOn: true, endsOn: true },
  });
  return { current: terms.find((t) => t.status === "active") ?? null, next: terms.find((t) => t.status === "upcoming") ?? null };
});

/** Calendar dates are stored as DATE (UTC midnight); format without shifting the day. */
export const formatDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export const getUniversityOverview = cache(async () => {
  const db = getDatabase();
  const [institution, campus, schools, programmes, courses, term] = await Promise.all([
    db.institution.findUnique({ where: { id: publicInstitutionId }, select: { name: true } }),
    db.campus.findFirst({ where: { institutionId: publicInstitutionId }, select: { name: true, city: true, state: true } }),
    db.school.findMany({ where: { institutionId: publicInstitutionId }, orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, departments: { orderBy: { name: "asc" }, select: { id: true, code: true, name: true } } } }),
    db.programme.count({ where: { institutionId: publicInstitutionId } }),
    db.courseDefinition.count({ where: { institutionId: publicInstitutionId, status: "active" } }),
    getActiveTerm(),
  ]);
  return institution ? { institution, campus, schools, programmeCount: programmes, courseCount: courses, term } : null;
});

export const listDepartments = cache(() => getDatabase().department.findMany({
  where: { institutionId: publicInstitutionId }, orderBy: [{ school: { code: "asc" } }, { name: "asc" }],
  select: {
    id: true, code: true, name: true, school: { select: { name: true } },
    programmes: { orderBy: { name: "asc" }, select: { id: true, name: true, shortName: true, level: true } },
    _count: { select: { courses: { where: { status: "active" } } } },
  },
}));

export const getDepartment = cache(async (slug: string) => {
  const id = idFor(slug);
  if (!id) return null;
  const db = getDatabase();
  const department = await db.department.findFirst({
    where: { id, institutionId: publicInstitutionId },
    select: {
      id: true, code: true, name: true, school: { select: { name: true } },
      programmes: { orderBy: [{ level: "asc" }, { name: "asc" }], select: { id: true, name: true, shortName: true, level: true, durationSemesters: true, annualIntake: true } },
      rooms: { where: { name: { not: null } }, orderBy: { code: "asc" }, select: { code: true, name: true, kind: true, capacity: true } },
      courses: { where: { status: "active" }, orderBy: { code: "asc" }, select: { code: true, title: true, credits: true, category: true, kind: true } },
    },
  });
  return department;
});

export const listProgrammes = cache(() => getDatabase().programme.findMany({
  where: { institutionId: publicInstitutionId }, orderBy: [{ level: "asc" }, { name: "asc" }],
  select: {
    id: true, code: true, name: true, shortName: true, level: true, durationSemesters: true, annualIntake: true,
    department: { select: { id: true, name: true } },
    regulations: { orderBy: { firstIntakeYear: "desc" }, take: 1, select: { code: true, totalCredits: true } },
  },
}));

type CurriculumEntry = { code: string; title: string; credits: number; category: string; kind: string; lectureHours: number; tutorialHours: number; practicalHours: number };
export type SemesterPlan = { semester: number; core: CurriculumEntry[]; electives: { group: string; name: string; credits: number; options: CurriculumEntry[] }[]; credits: number };

export const getProgramme = cache(async (slug: string) => {
  const id = idFor(slug);
  if (!id) return null;
  const db = getDatabase();
  const programme = await db.programme.findFirst({
    where: { id, institutionId: publicInstitutionId },
    select: {
      id: true, code: true, name: true, shortName: true, level: true, durationSemesters: true, annualIntake: true,
      department: { select: { id: true, name: true, school: { select: { name: true } } } },
      regulations: { orderBy: { firstIntakeYear: "desc" }, select: { id: true, code: true, firstIntakeYear: true, totalCredits: true } },
      cohorts: { orderBy: { admissionYear: "desc" }, select: { admissionYear: true, regulation: { select: { code: true } }, _count: { select: { sections: true } } } },
    },
  });
  if (!programme) return null;
  const term = await getActiveTerm();
  const intakes = programme.cohorts.map((c) => {
    const semester = term ? semesterFor(c.admissionYear, term) : null;
    return { admissionYear: c.admissionYear, regulation: c.regulation?.code ?? null, sections: c._count.sections,
      semester: semester !== null && semester >= 1 && semester <= programme.durationSemesters ? semester : null };
  });
  return { ...programme, intakes, term };
});

/** Semester-wise curriculum of one regulation, belonging to the given programme only. */
export const getCurriculum = cache(async (programmeId: string, regulationId: string) => {
  const rows = await getDatabase().curriculumCourse.findMany({
    where: { institutionId: publicInstitutionId, regulationId, regulation: { programmeId } },
    orderBy: [{ semester: "asc" }, { course: { code: "asc" } }],
    select: { semester: true, electiveGroup: true, electiveGroupName: true,
      course: { select: { code: true, title: true, credits: true, category: true, kind: true, lectureHours: true, tutorialHours: true, practicalHours: true } } },
  });
  const semesters = new Map<number, SemesterPlan>();
  for (const row of rows) {
    const plan = semesters.get(row.semester) ?? { semester: row.semester, core: [], electives: [], credits: 0 };
    semesters.set(row.semester, plan);
    if (!row.electiveGroup) { plan.core.push(row.course); plan.credits += row.course.credits; continue; }
    let group = plan.electives.find((g) => g.group === row.electiveGroup);
    if (!group) {
      group = { group: row.electiveGroup, name: row.electiveGroupName ?? row.electiveGroup, credits: row.course.credits, options: [] };
      plan.electives.push(group);
      plan.credits += row.course.credits;
    }
    group.options.push(row.course);
  }
  return [...semesters.values()];
});

const coursePageSize = 30;
export async function searchCourses(input: { q?: string; department?: string; category?: string; page?: number }) {
  const q = input.q?.trim().slice(0, 80) ?? "";
  const departmentId = input.department ? idFor(input.department) : null;
  const category = input.category && input.category in categoryLabels ? input.category : null;
  const page = Math.max(1, Math.min(Math.floor(input.page ?? 1), 100));
  const where = {
    institutionId: publicInstitutionId, status: "active",
    ...(departmentId ? { departmentId } : {}), ...(category ? { category } : {}),
    ...(q ? { OR: [{ code: { contains: q, mode: "insensitive" as const } }, { title: { contains: q, mode: "insensitive" as const } }] } : {}),
  };
  const db = getDatabase();
  const [total, items] = await Promise.all([
    db.courseDefinition.count({ where }),
    db.courseDefinition.findMany({ where, orderBy: { code: "asc" }, skip: (page - 1) * coursePageSize, take: coursePageSize,
      select: { code: true, title: true, credits: true, category: true, department: { select: { id: true, code: true } } } }),
  ]);
  return { q, departmentId, category, page, total, pages: Math.max(1, Math.ceil(total / coursePageSize)), items };
}

export const getCourse = cache(async (code: string) => {
  if (!/^[a-z]{2,3}\d{4}$/i.test(code)) return null;
  const course = await getDatabase().courseDefinition.findFirst({
    where: { institutionId: publicInstitutionId, code: code.toUpperCase(), status: "active" },
    select: {
      id: true, code: true, title: true, credits: true, lectureHours: true, tutorialHours: true, practicalHours: true, category: true, kind: true,
      description: true, units: true, experiments: true, outcomes: true, textbooks: true, revision: true,
      department: { select: { id: true, name: true } },
      prerequisites: { orderBy: { required: { code: "asc" } }, select: { required: { select: { code: true, title: true } } } },
      requiredBy: { where: { course: { status: "active" } }, orderBy: { course: { code: "asc" } }, select: { course: { select: { code: true, title: true } } } },
      curricula: { orderBy: [{ regulation: { programme: { name: "asc" } } }, { regulation: { firstIntakeYear: "desc" } }],
        select: { semester: true, electiveGroup: true, electiveGroupName: true,
          regulation: { select: { id: true, code: true, programme: { select: { id: true, name: true } } } } } },
    },
  });
  if (!course) return null;
  return {
    ...course,
    units: course.units as { number: number; title: string; topics: string[] }[],
    textbooks: course.textbooks as { title: string; authors: string; publisher: string }[],
  };
});

// ---- Calendar and notices (public projection) ----
// Only published, public-audience records are ever selected; drafts, withdrawn and targeted items never leave the database.
export const publicNoticeWhere = (now: Date) => ({ institutionId: publicInstitutionId, status: "published" as const, audienceKind: "public" as const, publishAt: { lte: now } });
export const publicEventWhere = { institutionId: publicInstitutionId, status: "published" as const, audienceKind: "public" as const };

export const noticeCategoryLabels: Record<string, string> = {
  academic: "Academic", examination: "Examinations", holiday: "Holidays", "student-affairs": "Student affairs", library: "Library", placement: "Training and placement", general: "General",
};
export const calendarCategoryLabels: Record<string, string> = {
  teaching: "Teaching", examination: "Examinations", registration: "Registration", holiday: "Holiday", deadline: "Deadline", event: "Event", administrative: "Administrative",
};
export const termSlug = slugFor;
/** Today's calendar date in India, as a UTC-midnight Date comparable with stored DATE columns. */
export function todayInIndia(now = academicNow()) {
  return new Date(new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10) + "T00:00:00.000Z");
}
export const formatDateTime = (d: Date) => d.toLocaleString("en-IN", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

const noticePageSize = 20;
export async function listPublicNotices(input: { view?: string; category?: string; page?: number }, now = academicNow()) {
  const archive = input.view === "archive";
  const category = input.category && input.category in noticeCategoryLabels ? input.category : null;
  const page = Math.max(1, Math.min(Math.floor(input.page ?? 1), 100));
  const where = {
    ...publicNoticeWhere(now), ...(category ? { category } : {}),
    ...(archive ? { expiresAt: { lte: now } } : { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }),
  };
  const db = getDatabase();
  const [total, items] = await Promise.all([
    db.notice.count({ where }),
    db.notice.findMany({ where, orderBy: [{ publishAt: "desc" }, { reference: "desc" }], skip: (page - 1) * noticePageSize, take: noticePageSize,
      select: { slug: true, reference: true, title: true, summary: true, category: true, publishAt: true, expiresAt: true, office: { select: { name: true } } } }),
  ]);
  return { archive, category, page, total, pages: Math.max(1, Math.ceil(total / noticePageSize)), items };
}

export const latestNotices = cache((take = 3) => getDatabase().notice.findMany({
  where: { ...publicNoticeWhere(academicNow()), OR: [{ expiresAt: null }, { expiresAt: { gt: academicNow() } }] },
  orderBy: { publishAt: "desc" }, take, select: { slug: true, reference: true, title: true, publishAt: true, office: { select: { name: true } } },
}));

export const getPublicNotice = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const notice = await getDatabase().notice.findFirst({
    where: { ...publicNoticeWhere(academicNow()), slug },
    select: {
      slug: true, reference: true, title: true, summary: true, body: true, category: true, publishAt: true, expiresAt: true, revision: true,
      office: { select: { name: true, location: true, hours: true } },
      relatedEvent: { select: { title: true, startsOn: true, endsOn: true, status: true, audienceKind: true, term: { select: { id: true } } } },
    },
  });
  if (!notice) return null;
  const event = notice.relatedEvent && notice.relatedEvent.status === "published" && notice.relatedEvent.audienceKind === "public" ? notice.relatedEvent : null;
  return { ...notice, relatedEvent: event, expired: notice.expiresAt !== null && notice.expiresAt <= academicNow() };
});

export const listTerms = cache(() => getDatabase().academicTerm.findMany({
  where: { institutionId: publicInstitutionId }, orderBy: { startsOn: "desc" },
  select: { id: true, name: true, status: true, startsOn: true, endsOn: true },
}));

export async function getPublicCalendar(input: { term?: string; category?: string }) {
  const terms = await listTerms();
  const term = terms.find((t) => input.term && termSlug(t.id) === input.term) ?? terms.find((t) => t.status === "active") ?? terms[0] ?? null;
  const category = calendarCategories.find((c) => c === input.category) ?? null;
  const events = term ? await getDatabase().calendarEvent.findMany({
    where: { ...publicEventWhere, termId: term.id, ...(category ? { category } : {}) },
    orderBy: [{ startsOn: "asc" }, { title: "asc" }],
    select: { id: true, title: true, category: true, startsOn: true, endsOn: true, description: true, notices: { where: publicNoticeWhere(academicNow()), select: { slug: true, title: true } } },
  }) : [];
  return { terms, term, category, events, unknownTerm: Boolean(input.term) && termSlug(term?.id ?? "") !== input.term };
}

export const upcomingEvents = cache((take = 4) => getDatabase().calendarEvent.findMany({
  where: { ...publicEventWhere, endsOn: { gte: todayInIndia() } }, orderBy: { startsOn: "asc" }, take,
  select: { id: true, title: true, category: true, startsOn: true, endsOn: true },
}));





// Policies: only published revisions are ever read; drafts stay in the database. Withdrawn policies remain readable.
const publicPolicyWhere = { institutionId: publicInstitutionId, status: { in: ["published" as const, "retired" as const] } };
const publishedRevisions = { where: { status: "published" as const }, orderBy: { version: "asc" as const } };

export async function listPublicPolicies(today = todayInIndia()) {
  const policies = await getDatabase().policy.findMany({
    where: publicPolicyWhere, orderBy: { title: "asc" },
    select: {
      slug: true, title: true, kind: true, summary: true, appliesTo: true, status: true, retiredOn: true, office: { select: { name: true } },
      revisions: { ...publishedRevisions, select: { version: true, status: true, effectiveFrom: true } },
    },
  });
  return policies.map(({ revisions, ...p }) => ({ ...p, ...selectRevisions(revisions, today) }));
}

export const getPublicPolicy = cache(async (slug: string, requestedVersion?: string, today = todayInIndia()) => {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const policy = await getDatabase().policy.findFirst({
    where: { ...publicPolicyWhere, slug },
    select: {
      slug: true, title: true, kind: true, summary: true, appliesTo: true, status: true, retiredOn: true, retiredNote: true,
      office: { select: { name: true, location: true, hours: true } },
      revisions: { ...publishedRevisions, select: { version: true, status: true, effectiveFrom: true, approvedBy: true, approvedOn: true, changeNote: true, sections: true } },
    },
  });
  if (!policy) return null;
  const { published, current, upcoming } = selectRevisions(policy.revisions, today);
  const asked = requestedVersion && /^\d{1,3}$/.test(requestedVersion) ? published.find((r) => r.version === Number(requestedVersion)) ?? null : null;
  const shown = asked ?? current ?? upcoming;
  if (!shown) return null;
  const sections = (shown.sections as { heading: string; paragraphs: string[] }[]);
  const next = published.find((r) => r.version > shown.version) ?? null;
  const state = shown === current ? "in-force" : shown.effectiveFrom.getTime() > today.getTime() ? "upcoming" : "superseded";
  return {
    ...policy, revisions: undefined, history: [...published].reverse(), current, upcoming, shown: { ...shown, sections }, state,
    supersededOn: state === "superseded" && next ? next.effectiveFrom : null,
    unknownVersion: Boolean(requestedVersion) && !asked,
  } as const;
});
