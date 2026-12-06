import { describe, expect, it } from "vitest";
import institution from "../fixtures/university/institution.json";
import personas from "../fixtures/university/personas.json";
import { institutionFixtureSchema, personaFixtureSchema, validateUniversityFixtures } from "../src/contracts/university";

const base = () => ({ i: institutionFixtureSchema.parse(structuredClone(institution)), p: personaFixtureSchema.parse(structuredClone(personas)) });

describe("university fixtures", () => {
  it("are valid and internally consistent", () => {
    const { i, p } = base();
    expect(validateUniversityFixtures(i, p)).toEqual([]);
    expect(i.terms.filter((t) => t.status === "active")).toHaveLength(1);
  });

  it("use only undeliverable persona emails and carry no passwords", () => {
    for (const person of personas.personas) expect(Object.keys(person).some((key) => /pass|secret|token/i.test(key))).toBe(false);
    expect(personaFixtureSchema.safeParse({ ...personas, personas: [{ ...personas.personas[0], email: "real.person@gmail.com" }] }).success).toBe(false);
  });

  it("reports broken references and impossible records", () => {
    const { i, p } = base();
    i.programmes[0].departmentId = "wmu-missing";
    i.terms[0].endsOn = i.terms[0].startsOn;
    p.personas[0].memberships[0].cohortId = "wmu-bba-2025"; // CSE student in a BBA intake
    p.personas[1].memberships[0].grants = [{ capability: "accounts.manage", departmentId: null }];
    p.personas[2].memberships[0].universityNumber = p.personas[0].memberships[0].universityNumber;
    const problems = validateUniversityFixtures(i, p).join("\n");
    expect(problems).toMatch(/unknown department wmu-missing/);
    expect(problems).toMatch(/ends before it starts/);
    expect(problems).toMatch(/department does not match cohort programme/);
    expect(problems).toMatch(/cannot hold capability grants/);
    expect(problems).toMatch(/Duplicate university number/);
  });

  it("requires exactly one active term", () => {
    const { i, p } = base();
    i.terms.forEach((t) => { t.status = "archived"; });
    expect(validateUniversityFixtures(i, p)).toContain("Exactly one active term is required");
  });
});
