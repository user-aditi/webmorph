import { describe, expect, it } from "vitest";
import { examState, semesterPlan, splitReleasedTotal } from "../src/domain/exam-plan";
const now = new Date("2026-12-05T06:00:00Z");
const rec = (title: string, iso: string) => ({ id: title, title, startsAt: new Date(iso), durationMinute: 60, room: "A" });
describe("semester exam plan", () => {
  it("labels completed, approaching, scheduled and unannounced components", () => {
    const plan = semesterPlan([rec("Internal assessment 1", "2026-08-24T04:30:00Z"), rec("Mid-semester examination", "2026-10-05T04:30:00Z"), rec("End-semester examination", "2026-12-14T03:30:00Z")], now);
    expect(plan.map((p) => p.state)).toEqual(["completed", "completed", "tba", "approaching"]);
    expect(examState(new Date("2027-02-01T00:00:00Z"), now)).toBe("scheduled");
    expect(examState(new Date("2026-12-05T10:00:00Z"), now)).toBe("today");
  });
});
describe("splitReleasedTotal", () => {
  it("adds up exactly to the total and respects every component maximum", () => {
    for (let t = 0; t <= 100; t++) {
      const parts = splitReleasedTotal(t)!;
      expect(parts.reduce((a, p) => a + p.obtained, 0)).toBe(t);
      for (const p of parts) expect(p.obtained).toBeLessThanOrEqual(p.maximum);
    }
    expect(splitReleasedTotal(78)!.map((p) => p.obtained)).toEqual([7, 12, 12, 47]);
    expect(splitReleasedTotal(101)).toBeNull();
  });
});
