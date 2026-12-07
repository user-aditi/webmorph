import { describe, expect, it } from "vitest";
import { detect } from "../src/morph/detect";
// Several objectives in one request (W-092, document 32 B4). Examples written for this rule, not from the held-out set.
const d = (q: string) => detect(q, null);

describe("requests that ask for several things at once", () => {
  it("keeps every objective a clause names, in the order asked", () => {
    expect(d("results and also placement status").slots.intents).toEqual(["performance", "placement"]);
    expect(d("show my week and my fees").slots.intents).toEqual(["week_plan", "fees"]);
    expect(d("my attendance, exams and fees").slots.intents).toEqual(["attendance_recovery", "exam_prep", "fees"]);
  });
  it("is confident, so the AI is not needed for it", () => {
    for (const q of ["attendance and results please", "how much fee is pending and can I skip tomorrow"]) {
      expect(d(q).confidence).toBeGreaterThanOrEqual(0.8);
      expect(d(q).needsModel).toBe(false);
    }
  });
  it("a single-action clause does not narrow the whole request to one step", () => {
    const r = d("what do I owe and when is my next exam");
    expect(r.slots.intents).toEqual(["fees", "exam_prep"]);
    expect(r.slots.only).toEqual([]);
    expect(d("when is my next exam").slots.only).toEqual(["exam_countdown"]); // alone, it is still one step
  });
  it("one objective said twice, or one with a detail, stays one objective", () => {
    expect(d("show my fees and the ledger").slots.intents).toEqual(["fees"]);
    expect(d("plan my week and keep it compact").slots.intents).toEqual(["week_plan"]);
  });
});
