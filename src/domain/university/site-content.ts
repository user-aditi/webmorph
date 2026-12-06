// Standing pages, public people profiles, facilities and admissions/fees: normalisation and validation.
// Reads files from disk: server/seed/test use only.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import { admissionsFileSchema, facilityFileSchema, pageFileSchema, peopleFileSchema } from "../../contracts/content";
import type { InstitutionFixture } from "../../contracts/university";
import { courseIdFor } from "./structure";

type Status = "draft" | "published" | "retired";
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export type PageRow = {
  id: string; slug: string; title: string; summary: string; sections: { heading: string; paragraphs: string[] }[]; searchText: string;
  officeId: string | null; status: Status; updatedOn: string; contentHash: string;
};
export type PersonRow = {
  id: string; slug: string; name: string; designation: string; isHead: boolean; departmentId: string | null; officeId: string | null;
  qualifications: string[]; researchAreas: string[]; courseIds: string[]; location: string; officeHours: string; bio: string; status: Status; contentHash: string;
};
export type FacilityRow = {
  id: string; slug: string; name: string; kind: z.output<typeof facilityFileSchema>["facilities"][number]["kind"]; officeId: string; policySlug: string | null;
  location: string; hours: string; summary: string; details: string[]; status: Status; contentHash: string;
};
export type AdmissionRow = {
  id: string; programmeId: string; intakeYear: number; academicYear: string; eligibility: string; selection: string; status: Status; contentHash: string;
  fees: { id: string; position: number; head: string; amountPaise: number; basis: "year" | "semester" | "once" }[];
};

/** Everything the site needs to know about the rest of the catalogue to check references. */
export type SiteContentContext = {
  institution: InstitutionFixture; officeIdByCode: Map<string, string>; courseIds: Set<string>; policySlugs: Set<string>;
};

const withHash = <T extends object>(row: T) => ({ ...row, contentHash: hash(row) });

export function normalizeSiteContent(ctx: SiteContentContext, raw: { pages: unknown; people: unknown; facilities: unknown; admissions: unknown }) {
  const problems: string[] = [];
  const parse = <S extends z.ZodType>(name: string, schema: S, value: unknown): z.output<S> | null => {
    const parsed = schema.safeParse(value);
    if (parsed.success) return parsed.data;
    problems.push(...parsed.error.issues.slice(0, 5).map((i) => `${name} ${i.path.join(".")}: ${i.message}`));
    return null;
  };
  const pageFile = parse("pages.json", pageFileSchema, raw.pages);
  const peopleFile = parse("people.json", peopleFileSchema, raw.people);
  const facilityFile = parse("facilities.json", facilityFileSchema, raw.facilities);
  const admissionsFile = parse("admissions.json", admissionsFileSchema, raw.admissions);
  const office = (label: string, code: string) => {
    const id = ctx.officeIdByCode.get(code);
    if (!id) problems.push(`${label}: unknown office ${code}`);
    return id ?? `missing:${code}`;
  };

  const pages: PageRow[] = (pageFile?.pages ?? []).map((p) => {
    const sections = p.sections.map((s) => ({ heading: s.h, paragraphs: s.p }));
    return withHash({
      id: `wmu-page-${p.slug}`, slug: p.slug, title: p.title, summary: p.summary, sections,
      searchText: [p.title, p.summary, ...sections.flatMap((s) => [s.heading, ...s.paragraphs])].join("\n"),
      officeId: p.office ? office(p.slug, p.office) : null, status: p.status, updatedOn: p.updated,
    });
  });
  const departments = new Set(ctx.institution.departments.map((d) => d.id));
  const people: PersonRow[] = (peopleFile?.people ?? []).map((p) => {
    const departmentId = p.department ? `wmu-${p.department}` : null;
    if (departmentId && !departments.has(departmentId)) problems.push(`${p.slug}: unknown department ${p.department}`);
    const courseIds = p.teaches.map((code) => {
      const id = courseIdFor(code);
      if (!ctx.courseIds.has(id)) problems.push(`${p.slug}: unknown course ${code}`);
      return id;
    });
    return withHash({
      id: `wmu-person-${p.slug}`, slug: p.slug, name: p.name, designation: p.designation, isHead: p.head, departmentId,
      officeId: p.office ? office(p.slug, p.office) : null, qualifications: p.qualifications, researchAreas: p.areas, courseIds,
      location: p.location, officeHours: p.hours, bio: p.bio, status: p.status,
    });
  });
  const facilities: FacilityRow[] = (facilityFile?.facilities ?? []).map((f) => {
    if (f.policy && !ctx.policySlugs.has(f.policy)) problems.push(`${f.slug}: unknown policy ${f.policy}`);
    return withHash({
      id: `wmu-facility-${f.slug}`, slug: f.slug, name: f.name, kind: f.kind, officeId: office(f.slug, f.office), policySlug: f.policy ?? null,
      location: f.location, hours: f.hours, summary: f.summary, details: f.details, status: f.status,
    });
  });
  const programmes = new Set(ctx.institution.programmes.map((p) => p.id));
  const admissions: AdmissionRow[] = (admissionsFile?.programmes ?? []).map((a) => {
    if (!programmes.has(a.programme)) problems.push(`admissions: unknown programme ${a.programme}`);
    const id = `${a.programme}-admission-${admissionsFile!.intakeYear}`;
    return withHash({
      id, programmeId: a.programme, intakeYear: admissionsFile!.intakeYear, academicYear: admissionsFile!.academicYear,
      eligibility: a.eligibility, selection: a.selection, status: a.status,
      fees: a.fees.map((f, i) => ({ id: `${id}-fee-${i + 1}`, position: i + 1, head: f.head, amountPaise: f.rupees * 100, basis: f.per })),
    });
  });

  const unique = (label: string, values: string[]) => {
    const seen = new Set<string>();
    for (const v of values) { if (seen.has(v)) problems.push(`Duplicate ${label} ${v}`); seen.add(v); }
  };
  unique("page slug", pages.map((p) => p.slug)); unique("person slug", people.map((p) => p.slug));
  unique("facility slug", facilities.map((f) => f.slug)); unique("admission programme", admissions.map((a) => a.programmeId));
  for (const a of admissions) {
    unique(`fee head in ${a.programmeId}`, a.fees.map((f) => f.head));
    if (a.status === "published" && !a.fees.some((f) => f.head === "Tuition")) problems.push(`${a.programmeId}: a published fee schedule needs a tuition fee`);
  }
  for (const d of ctx.institution.departments) {
    const heads = people.filter((p) => p.status === "published" && p.isHead && p.departmentId === d.id);
    if (heads.length > 1) problems.push(`${d.id}: more than one published head of department`);
  }
  for (const p of people) if (p.isHead && !p.departmentId) problems.push(`${p.slug}: only department members can be head of department`);
  for (const slug of ["about", "admissions", "disclosures", "help"])
    if (!pages.some((p) => p.slug === slug && p.status === "published")) problems.push(`pages.json: the ${slug} page must be published`);
  return { pages, people, facilities, admissions, problems };
}

export function loadSiteContent(ctx: SiteContentContext, root = path.join(process.cwd(), "fixtures")) {
  const dir = path.join(root, "university", "content");
  const read = (file: string) => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as unknown;
  return normalizeSiteContent(ctx, { pages: read("pages.json"), people: read("people.json"), facilities: read("facilities.json"), admissions: read("admissions.json") });
}

/** Builds the reference context from already-loaded structure and content. */
export function siteContentContext(institution: InstitutionFixture, structure: { courses: { id: string }[] }, content: { offices: { id: string; code: string }[]; policies: { slug: string; status: string }[] }): SiteContentContext {
  return {
    institution, officeIdByCode: new Map(content.offices.map((o) => [o.code, o.id])),
    courseIds: new Set(structure.courses.map((c) => c.id)), policySlugs: new Set(content.policies.filter((p) => p.status !== "draft").map((p) => p.slug)),
  };
}
