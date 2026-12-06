import { describe, expect, it } from "vitest";
import { detect } from "../src/morph/detect";
import { findEnrolled, teacherQuestion } from "../src/morph/enrolment";
import { compose } from "../src/morph/compose";

const enrolled = [
  { code: "CS2101", title: "Data Structures and Algorithms" },
  { code: "CS2102", title: "Computer Organization and Architecture" },
];

describe("requests found lagging in the diverse-query probe", () => {
  it("reads an upper-case short form as the subject", () => {
    expect(detect("what's my attendance in COA").slots.subjectQuery).toBe("coa");
    expect(detect("what is my GPA in sem 3").slots.subjectQuery).not.toBe("gpa");
  });
  it("shows only the task list for 'show my tasks'", () => {
    const d = detect("show my tasks");
    expect(d.slots.intents).toEqual(["week_plan"]);
    expect(d.slots.only).toEqual(["tasks"]);
  });
  it("treats 'plan my day' as today", () => {
    expect(detect("plan my day").slots.intents[0]).toBe("today");
  });
  it("answers who teaches a subject from enrolment", () => {
    expect(teacherQuestion("who teaches computer organization")).toBe("computer organization");
    expect(teacherQuestion("who is the teacher for DSA")).toBe("dsa");
    expect(findEnrolled(teacherQuestion("who teaches CS2101")!, enrolled)?.code).toBe("CS2101");
    expect(findEnrolled("dsa", enrolled)?.code).toBe("CS2101");
    expect(teacherQuestion("who is my mentor")).toBeNull();
    expect(teacherQuestion("show my attendance")).toBeNull();
  });
  it("answers 'which assignment is due first' with the coursework step alone", () => {
    for (const q of ["which assignment is due first", "what assignment is due next", "next assignment deadline"]) {
      const d = detect(q);
      expect(d.slots.intents, q).toEqual(["coursework"]);
      expect(d.slots.only, q).toEqual(["assignments"]);
    }
  });
  it("leaves out an empty task step, except when planning the week or asked for", () => {
    const today = compose(detect("plan my day").slots, {}, undefined, "desktop", ["tasks"]);
    expect(today.steps.map((s) => s.id)).not.toContain("tasks");
    expect(today.empty).toEqual(["tasks"]);
    expect(compose(detect("plan my week").slots, {}, undefined, "desktop", ["tasks"]).steps.map((s) => s.id)).toContain("tasks");
    expect(compose(detect("show my tasks").slots, {}, undefined, "desktop", ["tasks"]).steps.map((s) => s.id)).toEqual(["tasks"]);
    expect(compose(detect("plan my day").slots).steps.map((s) => s.id)).toContain("tasks");
  });
});
