import { describe, expect, it } from "vitest";
import { detect } from "../src/morph/detect";
import { compose } from "../src/morph/compose";
import { pageFor, pagesMatching } from "../src/morph/navigate";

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
