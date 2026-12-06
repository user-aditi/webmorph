import { z } from "zod";
import { capabilitySchema, universityRoleSchema } from "./access";

const id = z.string().regex(/^[a-z0-9][a-z0-9-]{1,79}$/);
const isoDate = z.iso.date();
const name = z.string().min(3).max(140);

export const institutionFixtureSchema = z.strictObject({
  origin: z.literal("project_authored"),
  institution: z.strictObject({ id, name, timeZone: z.string().min(3).max(60) }),
  campus: z.strictObject({ id, name, city: z.string().min(2).max(60), state: z.string().min(2).max(60) }),
  schools: z.array(z.strictObject({ id, code: z.string().regex(/^[A-Z]{2,6}$/), name })).min(1).max(20),
  departments: z.array(z.strictObject({ id, code: z.string().regex(/^[A-Z]{2,6}$/), schoolId: id, name })).min(1).max(50),
  programmes: z.array(z.strictObject({
    id, code: z.string().regex(/^[A-Z][A-Z-]{1,19}$/), departmentId: id, name, shortName: z.string().min(2).max(40),
    level: z.enum(["undergraduate", "postgraduate", "doctoral"]), durationSemesters: z.number().int().min(2).max(12),
    annualIntake: z.number().int().min(1).max(600),
  })).min(1).max(50),
  terms: z.array(z.strictObject({
    id, name: z.string().min(3).max(60), academicYear: z.number().int().min(2000).max(2100), parity: z.enum(["odd", "even"]),
    startsOn: isoDate, endsOn: isoDate, status: z.enum(["upcoming", "active", "archived"]),
  })).min(1).max(40),
  cohorts: z.array(z.strictObject({ id, programmeId: id, regulationId: id, admissionYear: z.number().int().min(2000).max(2100), name: z.string().min(3).max(80) })).min(1).max(200),
  sectionSize: z.number().int().min(10).max(120),
  buildings: z.array(z.strictObject({
    code: z.string().regex(/^[A-Z][A-Z0-9]{1,5}$/), name, departmentId: id.nullable(),
    floors: z.array(z.number().int().min(0).max(12)).min(1), roomsPerFloor: z.number().int().min(0).max(20),
    kind: z.enum(["classroom", "lecture_hall", "laboratory", "seminar_room", "auditorium"]), capacity: z.number().int().min(10).max(1000),
  })).min(1).max(30),
  rooms: z.array(z.strictObject({
    code: z.string().regex(/^[A-Z0-9][A-Z0-9-]{2,19}$/), building: z.string(), floor: z.number().int().min(0).max(12), departmentId: id.nullable(),
    kind: z.enum(["classroom", "lecture_hall", "laboratory", "seminar_room", "auditorium"]), capacity: z.number().int().min(10).max(1000), name: z.string().max(80).optional(),
  })).max(200),
});
export type InstitutionFixture = z.infer<typeof institutionFixtureSchema>;

/** "Unit title: topic; topic; topic" keeps hand-written syllabi compact and readable. */
const unitLine = z.string().min(8).max(600).transform((value, ctx) => {
  const split = value.indexOf(":");
  const title = split > 0 ? value.slice(0, split).trim() : "";
  const topics = split > 0 ? value.slice(split + 1).split(";").map((t) => t.trim()).filter(Boolean) : [];
  if (title.length < 3 || topics.length < 2) { ctx.addIssue({ code: "custom", message: `Unit needs "Title: topic; topic": ${value}` }); return z.NEVER; }
  return { title, topics };
});
export const courseCategories = ["BSC", "ESC", "HSMC", "PCC", "PEC", "OEC", "PROJ", "MC", "DSC", "DSE", "AEC", "SEC", "CORE", "ELEC"] as const;
export const electiveCategories = new Set(["PEC", "OEC", "DSE", "ELEC"]);
const courseFixture = z.strictObject({
  code: z.string().regex(/^[A-Z]{2,3}\d{4}$/),
  title: z.string().min(3).max(120),
  dept: z.string().regex(/^[a-z]{2,5}$/),
  ltp: z.tuple([z.number().int().min(0).max(6), z.number().int().min(0).max(3), z.number().int().min(0).max(32)]),
  credits: z.number().int().min(0).max(16),
  cat: z.enum(courseCategories),
  kind: z.enum(["theory", "integrated", "laboratory", "project", "seminar", "audit"]),
  pre: z.array(z.string().regex(/^[A-Z]{2,3}\d{4}$/)).max(4).default([]),
  desc: z.string().min(40).max(600),
  units: z.array(unitLine).max(6).default([]),
  labs: z.array(z.string().min(5).max(200)).max(14).default([]),
  co: z.array(z.string().min(15).max(220)).min(3).max(6),
  books: z.array(z.tuple([z.string().min(3).max(160), z.string().min(3).max(200), z.string().min(2).max(80)])).max(3).default([]),
  legacy: z.string().max(80).optional(),
});
export const courseFileSchema = z.strictObject({
  origin: z.literal("project_authored"),
  note: z.string().max(400).optional(),
  courses: z.array(courseFixture).min(1).max(120),
});
export type CourseFixture = z.infer<typeof courseFixture>;

export const curriculumFileSchema = z.strictObject({
  origin: z.literal("project_authored"),
  regulation: z.strictObject({ id, programmeId: id, code: z.string().regex(/^R\d{4}$/), firstIntakeYear: z.number().int().min(2000).max(2100), totalCredits: z.number().int().min(1).max(300) }),
  semesters: z.array(z.strictObject({
    semester: z.number().int().min(1).max(12),
    courses: z.array(z.string().regex(/^[A-Z]{2,3}\d{4}$/)).max(12),
    electives: z.array(z.strictObject({ group: z.string().regex(/^[A-Z]{1,4}-[IVX]{1,4}$/), name: z.string().min(3).max(60), options: z.array(z.string().regex(/^[A-Z]{2,3}\d{4}$/)).min(2).max(12) })).max(6).default([]),
  })).min(1).max(12),
});
export type CurriculumFixture = z.infer<typeof curriculumFileSchema>;

const membershipFixture = z.strictObject({
  role: universityRoleSchema,
  status: z.enum(["active", "suspended", "revoked"]).default("active"),
  universityNumber: z.string().regex(/^[A-Z0-9-]{4,20}$/),
  title: z.string().min(2).max(80),
  departmentId: id.nullable(),
  cohortId: id.optional(),
  grants: z.array(z.strictObject({ capability: capabilitySchema, departmentId: id.nullable() })).max(10),
});
export const personaFixtureSchema = z.strictObject({
  origin: z.literal("project_authored"),
  note: z.string(),
  personas: z.array(z.strictObject({
    key: z.string().regex(/^[a-z]{2,20}$/),
    name: z.string().min(2).max(80),
    email: z.email().refine((value) => value.endsWith("@example.invalid"), "Persona emails must be undeliverable"),
    memberships: z.array(membershipFixture).min(1).max(4),
  })).min(1).max(200),
});
export type PersonaFixture = z.infer<typeof personaFixtureSchema>;

/** Semester a cohort is in during a term: 2026 intake in the 2026–27 odd term is semester 1. */
export function semesterFor(admissionYear: number, term: { academicYear: number; parity: "odd" | "even" }) {
  return (term.academicYear - admissionYear) * 2 + (term.parity === "odd" ? 1 : 2);
}

/** Relational checks for institution and persona fixtures. Returns readable problems; empty means valid. */
export function validateUniversityFixtures(institution: InstitutionFixture, personas: PersonaFixture): string[] {
  const problems: string[] = [];
  const unique = (label: string, values: string[]) => {
    const seen = new Set<string>();
    for (const value of values) { if (seen.has(value)) problems.push(`Duplicate ${label}: ${value}`); seen.add(value); }
  };
  const schools = new Set(institution.schools.map((s) => s.id));
  const departments = new Set(institution.departments.map((d) => d.id));
  const programmes = new Map(institution.programmes.map((p) => [p.id, p]));
  const cohorts = new Map(institution.cohorts.map((c) => [c.id, c]));
  unique("school id", institution.schools.map((s) => s.id));
  unique("school code", institution.schools.map((s) => s.code));
  unique("department id", institution.departments.map((d) => d.id));
  unique("department code", institution.departments.map((d) => d.code));
  unique("programme id", institution.programmes.map((p) => p.id));
  unique("programme code", institution.programmes.map((p) => p.code));
  unique("term id", institution.terms.map((t) => t.id));
  unique("term slot", institution.terms.map((t) => `${t.academicYear}:${t.parity}`));
  unique("cohort id", institution.cohorts.map((c) => c.id));
  unique("cohort intake", institution.cohorts.map((c) => `${c.programmeId}:${c.admissionYear}`));
  for (const d of institution.departments) if (!schools.has(d.schoolId)) problems.push(`Department ${d.id} has unknown school ${d.schoolId}`);
  for (const p of institution.programmes) if (!departments.has(p.departmentId)) problems.push(`Programme ${p.id} has unknown department ${p.departmentId}`);
  for (const c of institution.cohorts) if (!programmes.has(c.programmeId)) problems.push(`Cohort ${c.id} has unknown programme ${c.programmeId}`);

  const terms = [...institution.terms].sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  terms.forEach((t, index) => {
    if (t.startsOn >= t.endsOn) problems.push(`Term ${t.id} ends before it starts`);
    const startYear = Number(t.startsOn.slice(0, 4));
    if (startYear !== (t.parity === "odd" ? t.academicYear : t.academicYear + 1)) problems.push(`Term ${t.id} dates do not match academic year ${t.academicYear} ${t.parity}`);
    if (index > 0 && terms[index - 1].endsOn >= t.startsOn) problems.push(`Term ${t.id} overlaps ${terms[index - 1].id}`);
  });
  const active = institution.terms.filter((t) => t.status === "active");
  if (active.length !== 1) problems.push("Exactly one active term is required");
  else {
    for (const t of institution.terms) {
      if (t.startsOn < active[0].startsOn && t.status !== "archived") problems.push(`Term ${t.id} precedes the active term but is not archived`);
      if (t.startsOn > active[0].startsOn && t.status !== "upcoming") problems.push(`Term ${t.id} follows the active term but is not upcoming`);
    }
    for (const c of institution.cohorts) {
      const programme = programmes.get(c.programmeId);
      const semester = semesterFor(c.admissionYear, active[0]);
      if (programme && (semester < 1 || semester > programme.durationSemesters)) problems.push(`Cohort ${c.id} would be in semester ${semester} of ${programme.durationSemesters} during the active term`);
    }
  }

  const buildingCodes = new Set(institution.buildings.map((b) => b.code));
  unique("building code", institution.buildings.map((b) => b.code));
  for (const b of institution.buildings) if (b.departmentId && !departments.has(b.departmentId)) problems.push(`Building ${b.code} has unknown department ${b.departmentId}`);
  for (const r of institution.rooms) {
    if (!buildingCodes.has(r.building)) problems.push(`Room ${r.code} is in unknown building ${r.building}`);
    if (r.departmentId && !departments.has(r.departmentId)) problems.push(`Room ${r.code} has unknown department ${r.departmentId}`);
  }

  unique("persona key", personas.personas.map((p) => p.key));
  unique("persona email", personas.personas.map((p) => p.email));
  unique("university number", personas.personas.flatMap((p) => p.memberships.map((m) => m.universityNumber)));
  for (const person of personas.personas) {
    unique(`role for ${person.key}`, person.memberships.map((m) => m.role));
    for (const m of person.memberships) {
      if (m.departmentId && !departments.has(m.departmentId)) problems.push(`${person.key}: unknown department ${m.departmentId}`);
      if (m.role === "student") {
        const cohort = m.cohortId ? cohorts.get(m.cohortId) : undefined;
        if (!cohort) problems.push(`${person.key}: student membership needs a known cohort`);
        else if (m.departmentId !== programmes.get(cohort.programmeId)?.departmentId) problems.push(`${person.key}: department does not match cohort programme`);
        if (m.grants.length) problems.push(`${person.key}: student memberships cannot hold capability grants`);
      } else if (m.cohortId) problems.push(`${person.key}: only students belong to a cohort`);
      for (const g of m.grants) if (g.departmentId && !departments.has(g.departmentId)) problems.push(`${person.key}: grant has unknown department ${g.departmentId}`);
      unique(`grant for ${person.key}/${m.role}`, m.grants.map((g) => `${g.capability}:${g.departmentId ?? "*"}`));
    }
  }
  return problems;
}
