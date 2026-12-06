import { describe, expect, it } from "vitest";
import legacy from "../fixtures/synthetic/catalog.json";
import { semesterFor } from "../src/contracts/university";
import { courseIdFor, curriculumRows, deriveSections, loadUniversityStructure, normalizeCourse, validateCatalogue } from "../src/domain/university/structure";

const structure = loadUniversityStructure();
const legacyIds = new Set(legacy.courses.map((c) => c.id));
const fresh = () => ({ courses: structure.courses.map((c) => structuredClone(c)), curricula: structure.curricula.map((c) => structuredClone(c)) });
const check = (courses = structure.courses, curricula = structure.curricula) => validateCatalogue(structure.institution, courses, curricula, legacyIds).join("\n");
const byCode = (courses: typeof structure.courses, code: string) => {
  const course = courses.find((c) => c.code === code);
  if (!course) throw new Error(`missing ${code}`);
  return course;
};

describe("university structure fixtures", () => {
  it("load without problems", () => {
    expect(structure.problems).toEqual([]);
    expect(structure.courses).toHaveLength(243);
    expect(structure.curricula).toHaveLength(8);
    expect(structure.sections).toHaveLength(29);
    expect(structure.rooms).toHaveLength(60);
  });

  it("keep every course's credits equal to L + T + P/2 (audit courses carry none)", () => {
    for (const c of structure.courses) {
      const expected = c.kind === "audit" ? 0 : c.lectureHours + c.tutorialHours + c.practicalHours / 2;
      expect(c.credits, c.code).toBe(expected);
    }
  });

  it("place every active intake within its programme length", () => {
    const programmes = new Map(structure.institution.programmes.map((p) => [p.id, p]));
    const cohorts = new Map(structure.institution.cohorts.map((c) => [c.id, c]));
    expect(structure.cohortSemesters).toHaveLength(structure.institution.cohorts.length);
    for (const { cohortId, semester } of structure.cohortSemesters) {
      const programme = programmes.get(cohorts.get(cohortId)?.programmeId ?? "");
      expect(semester).toBeGreaterThanOrEqual(1);
      expect(semester).toBeLessThanOrEqual(programme?.durationSemesters ?? 0);
    }
  });

  it("keep the legacy demonstration courses mapped", () => {
    expect(structure.courses.filter((c) => c.legacyCourseId).map((c) => c.legacyCourseId).sort()).toEqual([...legacyIds].sort());
  });
});

describe("semester arithmetic", () => {
  it("counts semesters from the admission year", () => {
    expect(semesterFor(2026, { academicYear: 2026, parity: "odd" })).toBe(1);
    expect(semesterFor(2023, { academicYear: 2026, parity: "odd" })).toBe(7);
    expect(semesterFor(2025, { academicYear: 2026, parity: "even" })).toBe(4);
  });
});

describe("derived records", () => {
  it("split intakes into sections of at most the section size", () => {
    const sections = deriveSections(structure.institution);
    expect(sections.filter((s) => s.cohortId === "wmu-btech-cse-2026").map((s) => s.code)).toEqual(["A", "B"]);
    expect(sections.filter((s) => s.cohortId === "wmu-phd-cse-2026").map((s) => s.code)).toEqual(["A"]);
    for (const s of sections) expect(s.capacity).toBeLessThanOrEqual(structure.institution.sectionSize);
  });

  it("give curriculum rows deterministic, unique ids", () => {
    const rows = curriculumRows("wmu", structure.curricula);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    expect(rows.find((r) => r.id === "wmu-btech-cse-r2023:cs2101")?.courseId).toBe(courseIdFor("CS2101"));
  });

  it("change the content hash only when authored content changes", () => {
    const raw = { code: "CS9999", title: "Sample Course", dept: "cse", ltp: [3, 0, 0] as [number, number, number], credits: 3, cat: "PEC" as const, kind: "theory" as const, pre: [], desc: "A course used only to check content hashing behaviour.", units: [], labs: [], co: ["Explain hashing behaviour", "Apply it", "Check it"], books: [] };
    const a = normalizeCourse(raw, "a.json"), b = normalizeCourse(raw, "b.json"), c = normalizeCourse({ ...raw, title: "Renamed Course" }, "a.json");
    expect(a.contentHash).toBe(b.contentHash);
    expect(a.contentHash).not.toBe(c.contentHash);
    expect(a.id).toBe("wmu-course-cs9999");
  });
});

describe("catalogue validation", () => {
  it("rejects credits that do not follow L-T-P", () => {
    const { courses } = fresh();
    byCode(courses, "CS2101").credits += 1;
    expect(check(courses)).toMatch(/CS2101: \d+ credits does not match L-T-P/);
  });

  it("rejects prerequisite cycles", () => {
    const { courses } = fresh();
    byCode(courses, "EC1101").prerequisites.push(courseIdFor("CS2102")); // CS2102 already requires EC1101
    expect(check(courses)).toMatch(/Prerequisite cycle/);
  });

  it("rejects a prerequisite placed in the same or a later semester", () => {
    const { courses } = fresh();
    const course = byCode(courses, "CS2101");
    const sameSemester = structure.curricula.find((c) => c.regulation.id === "wmu-btech-cse-r2023")?.semesters.find((s) => s.courses.includes("CS2101"))?.courses.find((code) => code !== "CS2101" && code.startsWith("CS"));
    course.prerequisites.push(courseIdFor(sameSemester ?? "CS2102"));
    expect(check(courses)).toMatch(/CS2101 in semester \d requires/);
  });

  it("rejects elective groups whose options carry different credits", () => {
    const { courses } = fresh();
    const course = byCode(courses, "CS4501");
    course.tutorialHours = 1; course.credits = 4;
    expect(check(courses)).toMatch(/elective group [A-Z]+-[IVX]+ options carry different credits/);
  });

  it("rejects elective-category courses placed as core", () => {
    const { curricula } = fresh();
    const sem = curricula[0].semesters.find((s) => s.electives.length);
    if (!sem) throw new Error("no elective semester");
    const group = sem.electives.shift();
    sem.courses.push(...(group?.options ?? []));
    expect(check(undefined, curricula)).toMatch(/is an elective category but is placed as a core course/);
  });

  it("rejects totals that disagree with the regulation and unplaced courses", () => {
    const { curricula } = fresh();
    curricula[0].regulation.totalCredits += 2;
    const dropped = curricula[0].semesters[0].courses.pop();
    const problems = check(undefined, curricula);
    expect(problems).toMatch(/semesters add up to \d+ credits but the regulation declares/);
    if (dropped && !structure.curricula.slice(1).some((c) => c.semesters.some((s) => s.courses.includes(dropped)))) expect(problems).toMatch(new RegExp(`${dropped} is not placed in any curriculum`));
  });
});
