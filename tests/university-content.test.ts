import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { noticeFileSchema } from "../src/contracts/content";
import { isCurrentNotice, isPublicEvent, isPublicNotice, loadUniversityContent, normalizeContent } from "../src/domain/university/content";
import { loadUniversityStructure } from "../src/domain/university/structure";

const { institution } = loadUniversityStructure();
const content = loadUniversityContent(institution);
const raw = () => ({
  offices: JSON.parse(fs.readFileSync("fixtures/university/content/offices.json", "utf8")),
  calendar: JSON.parse(fs.readFileSync("fixtures/university/content/calendar.json", "utf8")),
  notices: JSON.parse(fs.readFileSync("fixtures/university/content/notices.json", "utf8")),
  policies: JSON.parse(fs.readFileSync("fixtures/university/content/policies.json", "utf8")),
});
const notice = (slug: string) => {
  const n = content.notices.find((x) => x.slug === slug);
  if (!n) throw new Error(`missing ${slug}`);
  return n;
};

describe("calendar and notice fixtures", () => {
  it("load without problems", () => {
    expect(content.problems).toEqual([]);
    expect(content.offices).toHaveLength(8);
    expect(content.events.length).toBeGreaterThanOrEqual(40);
    expect(content.notices.length).toBeGreaterThanOrEqual(24);
  });

  it("include every visibility case the public site must handle", () => {
    const kinds = new Set(content.notices.map((n) => `${n.status}:${n.audienceKind}`));
    for (const k of ["published:public", "draft:public", "retired:public", "published:role", "published:programme", "published:cohort"]) expect(kinds).toContain(k);
    expect(content.events.some((e) => e.status === "draft")).toBe(true);
    expect(content.events.some((e) => e.audienceKind === "department")).toBe(true);
  });
});

describe("public visibility rule", () => {
  const now = new Date("2026-12-03T12:00:00+05:30");
  it("shows only published, public, already-published notices", () => {
    expect(isPublicNotice(notice("odd-semester-2026-27-academic-calendar"), now)).toBe(true);
    expect(isPublicNotice(notice("revised-examination-rules-draft"), now)).toBe(false);
    expect(isPublicNotice(notice("continuous-assessment-2-rescheduled"), now)).toBe(false);
    expect(isPublicNotice(notice("faculty-development-programme-obe"), now)).toBe(false);
    expect(isPublicNotice(notice("mentor-allocation-btech-cse-2026"), now)).toBe(false);
  });
  it("holds scheduled notices until their publication time", () => {
    const scheduled = notice("even-semester-2026-27-timetable");
    expect(isPublicNotice(scheduled, now)).toBe(false);
    expect(isPublicNotice(scheduled, new Date("2026-12-22T10:00:00+05:30"))).toBe(true);
  });
  it("separates current notices from the archive by expiry", () => {
    expect(isCurrentNotice(notice("course-registration-odd-semester-2026-27"), now)).toBe(false);
    expect(isCurrentNotice(notice("end-semester-examination-timetable"), now)).toBe(true);
  });
  it("keeps targeted and draft calendar entries private", () => {
    expect(isPublicEvent({ status: "published", audienceKind: "role" })).toBe(false);
    expect(isPublicEvent({ status: "draft", audienceKind: "public" })).toBe(false);
    expect(isPublicEvent({ status: "published", audienceKind: "public" })).toBe(true);
  });
});

describe("content validation", () => {
  it("rejects markup in notice text", () => {
    const r = raw();
    r.notices.notices[0].body[0] = "Read this <script>alert(1)</script> carefully please.";
    expect(noticeFileSchema.safeParse(r.notices).success).toBe(false);
  });

  it("rejects unknown audiences, offices, terms and related events", () => {
    const r = raw();
    r.notices.notices[0].audience = "cohort:wmu-btech-cse-1999";
    r.notices.notices[1].office = "XYZ";
    r.calendar.events[0].term = "wmu-1999-00-odd";
    r.notices.notices[2].event = "wmu-event-missing";
    const problems = normalizeContent(institution, r).problems.join("\n");
    expect(problems).toMatch(/unknown cohort audience wmu-btech-cse-1999/);
    expect(problems).toMatch(/unknown office XYZ/);
    expect(problems).toMatch(/unknown term wmu-1999-00-odd/);
    expect(problems).toMatch(/unknown related event wmu-event-missing/);
  });

  it("rejects dates and references that do not agree", () => {
    const r = raw();
    r.calendar.events[1].to = "2025-01-01";
    r.calendar.events[2].from = "2030-01-01";
    r.notices.notices[3].ref = "EC/2026/074";
    r.notices.notices[4].ref = "AO/2019/079";
    r.notices.notices[5].expires = "2026-07-01T10:00+05:30";
    r.notices.notices[6].slug = r.notices.notices[7].slug;
    const problems = normalizeContent(institution, r).problems.join("\n");
    expect(problems).toMatch(/ends before it starts/);
    expect(problems).toMatch(/dates fall outside/);
    expect(problems).toMatch(/does not match the issuing office/);
    expect(problems).toMatch(/reference year 2019 differs/);
    expect(problems).toMatch(/expires before it is published/);
    expect(problems).toMatch(/Duplicate notice slug/);
  });

  it("rejects a public notice that links to a private calendar entry", () => {
    const r = raw();
    const target = r.notices.notices.find((n: { slug: string }) => n.slug === "odd-semester-2026-27-academic-calendar");
    target.event = "wmu-event-2627o-fdp";
    expect(normalizeContent(institution, r).problems.join("\n")).toMatch(/public notice links to a non-public calendar entry/);
  });
});
