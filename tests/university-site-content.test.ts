import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { loadUniversityContent } from "../src/domain/university/content";
import { loadSiteContent, normalizeSiteContent, siteContentContext } from "../src/domain/university/site-content";
import { loadUniversityStructure } from "../src/domain/university/structure";

const structure = loadUniversityStructure();
const content = loadUniversityContent(structure.institution);
const ctx = siteContentContext(structure.institution, structure, content);
const site = loadSiteContent(ctx);
const read = (file: string) => JSON.parse(fs.readFileSync(`fixtures/university/content/${file}`, "utf8"));
const raw = () => ({ pages: read("pages.json"), people: read("people.json"), facilities: read("facilities.json"), admissions: read("admissions.json") });
const problems = (r: ReturnType<typeof raw>) => normalizeSiteContent(ctx, r).problems.join("\n");

describe("site content fixtures", () => {
  it("load without problems", () => {
    expect(site.problems).toEqual([]);
    expect(site.pages.map((p) => p.slug).sort()).toEqual(["about", "admissions", "disclosures", "help"]);
    expect(site.people.length).toBeGreaterThanOrEqual(20);
    expect(site.facilities.length).toBeGreaterThanOrEqual(8);
    expect(site.admissions).toHaveLength(structure.institution.programmes.length);
  });
  it("give every department one published head and keep a draft profile", () => {
    for (const d of structure.institution.departments)
      expect(site.people.filter((p) => p.status === "published" && p.isHead && p.departmentId === d.id), d.id).toHaveLength(1);
    expect(site.people.some((p) => p.status === "draft")).toBe(true);
  });
  it("store fees as whole paise", () => {
    const cse = site.admissions.find((a) => a.programmeId === "wmu-btech-cse");
    expect(cse?.fees.find((f) => f.head === "Tuition")).toMatchObject({ amountPaise: 16_500_000, basis: "year" });
    expect(site.admissions.flatMap((a) => a.fees).every((f) => Number.isInteger(f.amountPaise))).toBe(true);
  });
  it("keep public profiles free of account data", () => {
    const text = JSON.stringify(site.people);
    expect(text).not.toMatch(/example\.invalid|universityNumber|FAC-|STF-|password/);
  });
  it("claim no external accreditation or ranking", () => {
    const text = JSON.stringify([site.pages.filter((p) => p.slug !== "disclosures"), site.people, site.facilities, site.admissions]);
    expect(text).not.toMatch(/\b(NAAC|NIRF|AICTE|UGC|accredited|ranked)\b/i);
  });
});

describe("site content validation", () => {
  it("rejects markup and unknown references", () => {
    const r = raw();
    r.pages.pages[0].sections[0].p[0] = "Welcome to <i>the</i> university, a place for learning.";
    r.people.people[0].teaches = ["CS9999"];
    r.people.people[1].department = "physics";
    r.facilities.facilities[0].office = "XYZ";
    r.facilities.facilities[0].policy = "no-such-policy";
    r.admissions.programmes[0].programme = "wmu-btech-xyz";
    const p = problems(r);
    expect(p).toMatch(/Plain text only/);
    expect(p).toMatch(/unknown course CS9999/);
    expect(p).toMatch(/unknown department physics/);
    expect(p).toMatch(/unknown office XYZ/);
    expect(p).toMatch(/unknown policy no-such-policy/);
    expect(p).toMatch(/unknown programme wmu-btech-xyz/);
  });
  it("rejects a person in both a department and an office, two heads, duplicates and a schedule without tuition", () => {
    const both = raw();
    both.people.people[2].office = "AO";
    expect(problems(both)).toMatch(/exactly one department or office/);
    const r = raw();
    r.people.people[3].head = true;
    r.facilities.facilities[1].slug = r.facilities.facilities[0].slug;
    r.admissions.programmes[1].fees = r.admissions.programmes[1].fees.filter((f: { head: string }) => f.head !== "Tuition");
    const p = problems(r);
    expect(p).toMatch(/wmu-cse: more than one published head/);
    expect(p).toMatch(/Duplicate facility slug/);
    expect(p).toMatch(/needs a tuition fee/);
  });
  it("requires the standing pages to be published", () => {
    const r = raw();
    r.pages.pages.find((p: { slug: string }) => p.slug === "disclosures").status = "draft";
    expect(problems(r)).toMatch(/the disclosures page must be published/);
  });
});
