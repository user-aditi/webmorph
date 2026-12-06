// Public projection of standing pages, people, facilities, admissions and site search.
// Only published rows are read; public profiles carry no account, email or university number.
import { cache } from "react";
import { getDatabase } from "../../services/database";
import { publicInstitutionId } from "./public-queries";

const published = { institutionId: publicInstitutionId, status: "published" as const };
const sectionsOf = (value: unknown) => value as { heading: string; paragraphs: string[] }[];

export const facilityKindLabels = {
  academic: "Learning and teaching", residential: "Living on campus", services: "Student services", health: "Health and wellbeing", sports: "Sport", transport: "Getting here",
} as const;
export const feeBasisLabels = { year: "per year", semester: "per semester", once: "once, on admission" } as const;
export const formatRupees = (paise: number) => (paise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export const getSitePage = cache(async (slug: string) => {
  const page = await getDatabase().sitePage.findFirst({
    where: { ...published, slug },
    select: { slug: true, title: true, summary: true, sections: true, updatedOn: true, revision: true, office: { select: { name: true, location: true, hours: true } } },
  });
  return page ? { ...page, sections: sectionsOf(page.sections) } : null;
});

const personCard = { slug: true, name: true, designation: true, isHead: true, researchAreas: true, department: { select: { id: true, name: true } }, office: { select: { code: true, name: true } } } as const;

export async function listPeople(input: { department?: string }) {
  const db = getDatabase();
  const departments = await db.department.findMany({ where: { institutionId: publicInstitutionId }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const department = departments.find((d) => input.department && d.id === `wmu-${input.department}`) ?? null;
  const people = await db.personProfile.findMany({
    where: { ...published, ...(department ? { departmentId: department.id } : {}) },
    orderBy: [{ isHead: "desc" }, { name: "asc" }], select: personCard,
  });
  const byDepartment = departments.map((d) => ({ ...d, people: people.filter((p) => p.department?.id === d.id) })).filter((g) => g.people.length);
  const officeStaff = department ? [] : people.filter((p) => !p.department);
  return { departments, department, unknownDepartment: Boolean(input.department) && !department, byDepartment, officeStaff, total: people.length };
}

export const getPerson = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const db = getDatabase();
  const person = await db.personProfile.findFirst({
    where: { ...published, slug },
    select: {
      ...personCard, qualifications: true, courseIds: true, location: true, officeHours: true, bio: true,
      office: { select: { code: true, name: true, location: true, hours: true } },
    },
  });
  if (!person) return null;
  const courses = await db.courseDefinition.findMany({
    where: { institutionId: publicInstitutionId, id: { in: person.courseIds }, status: "active" }, orderBy: { code: "asc" }, select: { code: true, title: true },
  });
  return { ...person, courses };
});

export const peopleTeaching = cache((courseId: string) => getDatabase().personProfile.findMany({
  where: { ...published, courseIds: { has: courseId } }, orderBy: { name: "asc" }, select: { slug: true, name: true, designation: true },
}));

export const peopleInDepartment = cache((departmentId: string) => getDatabase().personProfile.findMany({
  where: { ...published, departmentId }, orderBy: [{ isHead: "desc" }, { name: "asc" }], select: { slug: true, name: true, designation: true, isHead: true },
}));

export const listFacilities = cache(() => getDatabase().facility.findMany({
  where: published, orderBy: { name: "asc" },
  select: { slug: true, name: true, kind: true, location: true, hours: true, summary: true, details: true, policySlug: true, office: { select: { name: true } } },
}));

export const listOffices = cache(() => getDatabase().office.findMany({
  where: { institutionId: publicInstitutionId }, orderBy: { name: "asc" },
  select: { code: true, name: true, location: true, hours: true, people: { where: { status: "published" }, orderBy: { name: "asc" }, select: { slug: true, name: true, designation: true } } },
}));

const levelOrder = { undergraduate: 0, postgraduate: 1, doctoral: 2 } as const;
export const getAdmissions = cache(async () => {
  const rows = await getDatabase().programmeAdmission.findMany({
    where: published, orderBy: [{ intakeYear: "desc" }, { programme: { name: "asc" } }],
    select: {
      intakeYear: true, academicYear: true, eligibility: true, selection: true,
      programme: { select: { id: true, name: true, shortName: true, level: true, durationSemesters: true, annualIntake: true } },
      fees: { orderBy: { position: "asc" }, select: { head: true, amountPaise: true, basis: true } },
    },
  });
  const intakeYear = rows[0]?.intakeYear ?? null;
  const current = rows.filter((r) => r.intakeYear === intakeYear).sort((a, b) => levelOrder[a.programme.level] - levelOrder[b.programme.level]);
  return current.map((r) => {
    const yearly = r.fees.reduce((n, f) => n + (f.basis === "year" ? f.amountPaise : f.basis === "semester" ? f.amountPaise * 2 : 0), 0);
    const once = r.fees.reduce((n, f) => n + (f.basis === "once" ? f.amountPaise : 0), 0);
    return { ...r, firstYearPaise: yearly + once, yearlyPaise: yearly };
  });
});

// Site search: bounded, case-insensitive matching over published public records only.
