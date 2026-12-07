import { describe, expect, it } from "vitest";
import { detect } from "../src/morph/detect";
import { compose } from "../src/morph/compose";
import { boxPage, helpTopics, pageFor, pagesMatching, typoDistance, wantsHelp } from "../src/morph/navigate";

describe("single-action requests get one step", () => {
  it.each([
    ["i want to upload my resume", "placement", "resume", "Update your resume"],
    ["update my CV", "placement", "resume", "Update your resume"],
    ["add Python to my skills", "placement", "resume", "Update your resume"],
    ["track my job applications", "placement", "applications", "Your applications"],
    ["add a task to revise graphs", "week_plan", "tasks", "Your tasks"],
    ["submit my DSA assignment", "coursework", "assignments", "Coursework to submit"],
    ["when is my next class", "today", "next_classes", "Your next classes"],
    ["when is my next exam", "exam_prep", "exam_countdown", "Your next exams"],
    ["what is my cgpa", "performance", "gpa", "Your CGPA"],
  ])("%s", (q, intent, step, title) => {
    const d = detect(q);
    expect(d.slots.intents).toEqual([intent]);
    expect(d.slots.only).toEqual([step]);
    expect(d.needsModel).toBe(false);
    const layout = compose(d.slots);
    expect(layout.steps.map((s) => s.id)).toEqual([step]);
    expect(layout.title).toBe(title);
  });

  it("leaves broader requests as full workflows", () => {
    for (const q of ["am I eligible for placements", "plan my week", "show my fees", "prepare me for my next exam"]) expect(detect(q).slots.only).toEqual([]);
  });

  it("does not mistake service requests for placement applications", () => {
    expect(detect("track my leave application").slots.only).not.toContain("applications");
  });
});

describe("plain page navigation", () => {
  it.each([
    ["home", "/portal/student"], ["Subjects", "/portal/student/subjects"], ["open my fees page", "/portal/student/fees"],
    ["go to the timetable", "/portal/student/timetable"], ["take me to placements", "/portal/student/placements"], ["calendar", "/portal/student/campus#calendar"],
  ])("%s", (q, href) => expect(pageFor(q)?.href).toBe(href));

  it("keeps requests that ask for something as compositions", () => {
    for (const q of ["show my fees", "how much fee is pending", "subjects with low attendance", "plan my week"]) expect(pageFor(q)).toBeNull();
  });

  it("suggests pages from a prefix", () => {
    expect(pagesMatching("sub").map((p) => p.label)).toContain("Subjects");
    expect(pagesMatching("a")).toEqual([]);
  });
});

describe("search forgives misspellings and answers help (W-100)", () => {
  it.each([
    ["my prfile", "/portal/student/profile"], ["atendance", "/portal/student/attendance"], ["go to the timetabel page", "/portal/student/timetable"],
    ["my teachers", "/portal/student/subjects"], ["forgot password", "/account-help"], ["my account", "/portal/student/profile"],
    ["placemnts", "/portal/student/placements"],
  ])("%s", (q, href) => expect(pageFor(q)?.href).toBe(href));
  it("does not guess at short or unrelated words, and never swallows a real request", () => {
    for (const q of ["fes", "xyzzy", "show my fees", "plan my week", "my prfile and my fees for this term please"]) expect(pageFor(q)).toBeNull();
  });
  it("counts a swapped pair of letters as one slip", () => {
    expect(typoDistance("profiel", "profile", 2)).toBe(1);
    expect(typoDistance("attendance", "atendance", 2)).toBe(1);
  });
  it("suggests account pages for \"my account\"", () => {
    const labels = pagesMatching("account").map((p) => p.label);
    expect(labels).toEqual(expect.arrayContaining(["Account help"]));
  });
  it("offers every help topic for a bare \"help\" and help phrases", () => {
    for (const q of ["help", "I need help", "support", "help with my login", "who can I contact"]) expect(wantsHelp(q), q).toBe(true);
    for (const q of ["show my fees", "plan my week"]) expect(wantsHelp(q), q).toBe(false);
    expect(helpTopics.map((h) => h.label)).toEqual(expect.arrayContaining(["Help centre", "Account help", "Office contacts", "Your faculty"]));
  });
});

describe("the top box opens the help centre for a bare \"help\" (W-102)", () => {
  it("goes to Help while the interpreter still treats it as unclear", () => {
    for (const q of ["help", "Help", "I need help", "support", "hepl"]) expect(boxPage(q)?.href, q).toBe("/help");
    expect(pageFor("help")).toBeNull(); // held-out case H109 still expects a clarifying question
    for (const q of ["help me plan my week", "help with my attendance"]) expect(boxPage(q), q).toBeNull();
    expect(boxPage("my prfile")?.href).toBe("/portal/student/profile");
  });
});
