import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { policyFileSchema } from "../src/contracts/content";
import { loadUniversityContent } from "../src/domain/university/content";
import { normalizePolicies, publishedRevisionChanges, selectRevisions, validatePolicies } from "../src/domain/university/policies";
import { loadUniversityStructure } from "../src/domain/university/structure";

const { institution } = loadUniversityStructure();
const content = loadUniversityContent(institution);
const offices = new Map(content.offices.map((o) => [o.code, o.id]));
const raw = () => JSON.parse(fs.readFileSync("fixtures/university/content/policies.json", "utf8"));
const problemsFor = (file: unknown) => {
  const parsed = policyFileSchema.safeParse(file);
  if (!parsed.success) return parsed.error.issues.map((i) => i.message).join("\n");
  return validatePolicies(normalizePolicies(parsed.data, offices)).join("\n");
};
const policy = (slug: string) => {
  const p = content.policies.find((x) => x.slug === slug);
  if (!p) throw new Error(`missing ${slug}`);
  return p;
};
const dated = (slug: string) => policy(slug).revisions.map((r) => ({ ...r, effectiveFrom: new Date(`${r.effectiveFrom}T00:00:00Z`) }));
const today = new Date("2026-12-03T00:00:00Z");

describe("policy fixtures", () => {
  it("load without problems and cover every revision case", () => {
    expect(content.problems).toEqual([]);
    expect(content.policies.length).toBeGreaterThanOrEqual(9);
    expect(content.policies.some((p) => p.kind === "procedure")).toBe(true);
    expect(content.policies.some((p) => p.status === "retired")).toBe(true);
    expect(content.policies.some((p) => p.revisions.some((r) => r.status === "draft"))).toBe(true);
  });
});

describe("which revision a reader sees", () => {
  it("picks the latest revision already in effect and marks earlier ones superseded", () => {
    const { current, upcoming, published } = selectRevisions(dated("attendance"), today);
    expect(current?.version).toBe(2);
    expect(upcoming).toBeNull();
    expect(published.map((r) => r.version)).toEqual([1, 2]);
    expect(selectRevisions(dated("attendance"), new Date("2026-06-30T00:00:00Z")).current?.version).toBe(1);
  });
  it("announces a published revision that takes effect later without applying it early", () => {
    const before = selectRevisions(dated("examination-and-assessment-regulations"), today);
    expect(before.current?.version).toBe(1);
    expect(before.upcoming?.version).toBe(2);
    const after = selectRevisions(dated("examination-and-assessment-regulations"), new Date("2027-01-04T00:00:00Z"));
    expect(after.current?.version).toBe(2);
    expect(after.upcoming).toBeNull();
  });
  it("never selects a draft, even after its intended date", () => {
    const later = selectRevisions(dated("grading-and-credits"), new Date("2028-01-01T00:00:00Z"));
    expect(later.current?.version).toBe(1);
    expect(later.published.every((r) => r.status === "published")).toBe(true);
  });
});

describe("policy validation", () => {
  it("rejects markup, unknown offices and missing approval", () => {
    const r = raw();
    r.policies[0].revisions[0].sections[0].p[0] = "Attendance <b>matters</b> for every single course.";
    expect(problemsFor(r)).toMatch(/Plain text only/);
    const s = raw();
    s.policies[0].office = "XYZ";
    expect(problemsFor(s)).toMatch(/unknown office XYZ/);
    const t = raw();
    delete t.policies[0].revisions[0].approvedBy;
    expect(problemsFor(t)).toMatch(/needs approvedBy and approvedOn/);
  });
  it("rejects out-of-order versions, dates and withdrawals", () => {
    const r = raw();
    r.policies[0].revisions[1].version = 3;
    r.policies[1].revisions[1].effective = "2023-01-01";
    r.policies[2].revisions[0].approvedOn = "2024-01-01";
    r.policies[8].retired.on = "2023-01-01";
    r.policies[3].slug = r.policies[4].slug;
    const problems = problemsFor(r);
    expect(problems).toMatch(/versions must run 1, 2, 3/);
    expect(problems).toMatch(/must take effect after version 1/);
    expect(problems).toMatch(/takes effect before it was approved/);
    expect(problems).toMatch(/withdrawn on 2023-01-01, before a revision takes effect/);
    expect(problems).toMatch(/Duplicate policy slug/);
  });
  it("rejects a published policy with only drafts", () => {
    const r = raw();
    r.policies[3].revisions[0].status = "draft";
    expect(problemsFor(r)).toMatch(/needs at least one published revision/);
  });
});

describe("published text is immutable", () => {
  const existing = policy("attendance").revisions.map((r) => ({ id: r.id, status: r.status, contentHash: r.contentHash }));
  it("accepts unchanged fixtures and new versions", () => {
    expect(publishedRevisionChanges(existing, existing)).toEqual([]);
    expect(publishedRevisionChanges(existing, [...existing, { id: "wmu-policy-attendance-v3", status: "published", contentHash: "x" }])).toEqual([]);
  });
  it("refuses an edit, an unpublish or a removal of a published revision", () => {
    const r = raw();
    r.policies[0].revisions[1].sections[1].p[0] = r.policies[0].revisions[1].sections[1].p[0].replace("75 percent", "70 percent");
    const edited = normalizePolicies(policyFileSchema.parse(r), offices)[0].revisions;
    expect(publishedRevisionChanges(existing, edited).join("\n")).toMatch(/attendance-v2: published text cannot be edited/);
    expect(publishedRevisionChanges(existing, existing.map((x) => ({ ...x, status: "draft" }))).join("\n")).toMatch(/cannot return to draft/);
    expect(publishedRevisionChanges(existing, existing.slice(0, 1)).join("\n")).toMatch(/attendance-v2: a published revision cannot be removed/);
  });
  it("lets a draft be edited or published without a new version", () => {
    const draft = [{ id: "d", status: "draft", contentHash: "a" }];
    expect(publishedRevisionChanges(draft, [{ id: "d", status: "published", contentHash: "b" }])).toEqual([]);
  });
});
