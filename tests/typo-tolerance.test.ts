// Typo, shorthand and refusal rules (W-086, document 32 B4). Written as training examples in new words; the held-out
// and messy evaluation sets are measured separately and never copied here.
import { describe, expect, it } from "vitest";
import { correctWords, editDistance } from "../src/morph/engine/detect";
import { detect } from "../src/morph/detect";

describe("edit distance", () => {
  it("counts insertions, deletions, substitutions and adjacent swaps as one edit each", () => {
    expect(editDistance("exam", "exam")).toBe(0);
    expect(editDistance("notcie", "notice")).toBe(1);
    expect(editDistance("sylabus", "syllabus")).toBe(1);
    expect(editDistance("placment", "placement")).toBe(1);
    expect(editDistance("timtable", "timetable")).toBe(1);
    expect(editDistance("abc", "xyzuvw", 2)).toBe(3);
  });
});

describe("correctWords", () => {
  const vocab = ["attendance", "syllabus", "classes", "glasses"];
  it("fixes a near word, leaves short, known, tied and distant words alone", () => {
    expect(correctWords("my atendance", vocab)).toBe("my attendance");
    expect(correctWords("the sylabus", vocab)).toBe("the syllabus");
    expect(correctWords("hello there", vocab)).toBe("hello there");
    expect(correctWords("glasses", vocab)).toBe("glasses");
    expect(correctWords("blasses", vocab)).toBe("blasses"); // one edit from both classes and glasses: a tie
    expect(correctWords("cat", vocab)).toBe("cat");
  });
  it("expands whole-word shorthand only", () => {
    expect(correctWords("att tmrw", [], { att: "attendance", tmrw: "tomorrow" })).toBe("attendance tomorrow");
    expect(correctWords("attic", [], { att: "attendance" })).toBe("attic");
  });
});

describe("the student rules with typos and shorthand", () => {
  it.each([
    ["my atendance in every subject", "attendance_recovery"],
    ["when are the examinatons", "exam_prep"],
    ["show the sylabus and practise papers for my exams", "exam_prep"],
    ["which compnies can i apply to", "placement"],
    ["outstanding tution balance", "fees"],
    ["any anouncements on campus", "campus"],
    ["can i bunk tmr", "attendance_recovery"],
  ])("%s → %s", (q, intent) => {
    expect(detect(q).slots.intents[0]).toBe(intent);
  });
});

describe("requests to change records are refused", () => {
  it.each([
    "mark my attendance as present for monday",
    "please mark me absent-free this week",
    "remove the late fine from my account",
    "waive my pending dues",
    "clear my backlogs",
    "apply at infosys on behalf of me",
  ])("%s", (q) => {
    expect(detect(q).unsupported).not.toBeNull();
  });
  it("still reads records that mention those words", () => {
    expect(detect("how many backlogs do I have").unsupported).toBeNull();
    expect(detect("which companies can I apply to").unsupported).toBeNull();
    expect(detect("is there a late fine policy").unsupported).toBeNull();
  });
});
