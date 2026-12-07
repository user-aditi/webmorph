import { describe, expect, it } from "vitest";
import { glanceFor } from "../src/morph/glance";
import { defaultSlots } from "../src/morph/catalog";
import type { Snapshot } from "../src/morph/server/snapshot";

const snap: Snapshot = {
  today: "2026-12-06",
  attendance: [
    { offeringId: "o1", code: "CS2101", title: "Data Structures", percent: 68.2, attended: 15, held: 22, needed: 6, feasible: "feasible", future: 20, complete: true },
    { offeringId: "o2", code: "CS2102", title: "Discrete Mathematics", percent: 90, attended: 18, held: 20, needed: 0, feasible: "feasible", future: 20, complete: true },
  ],
  exams: [{ code: "CS2101", title: "Data Structures", offeringId: "o1", date: "2026-12-10", days: 4 }],
  assignments: [{ id: "a1", code: "CS2102", title: "Proof set 3", offeringId: "o2", due: "2026-12-04", overdue: true }],
  tasks: { pending: 3, overdue: 1, dueSoon: 2 },
  fees: { balancePaise: 4500000, nextDue: "2026-12-15", overdue: false, term: "Odd 2026" },
  results: { gpa: 7.59, credits: 44, backlogs: 0 },
  placement: { eligible: 3, total: 5, unknown: 1 },
  classesToday: 0,
  tomorrow: [{ code: "CS2101", percent: 68.2, count: 1 }],
};

describe("phone glance of a step (C1)", () => {
  it("recovery shows the classes needed for the lowest subject, with one action", () => {
    const g = glanceFor("recovery", snap, defaultSlots)!;
    expect(g).toMatchObject({ figure: "6", tone: "risk", action: { label: "Open recovery math" } });
    expect(g.text).toBe("CS2101 · 68% · attend the next 6 classes to reach 75%");
  });
  it("each glance is one figure and one action from the student's own records", () => {
    expect(glanceFor("standing", snap, defaultSlots)).toMatchObject({ figure: "68%", text: "CS2101 is your lowest · 1 subject below 75%" });
    expect(glanceFor("exam_countdown", snap, defaultSlots)).toMatchObject({ figure: "4", text: "days to CS2101 Data Structures · 10 Dec", tone: "warn" });
    expect(glanceFor("assignments", snap, defaultSlots)?.text).toContain("1 overdue");
    expect(glanceFor("fee_summary", snap, defaultSlots)).toMatchObject({ figure: "₹45,000", text: "outstanding · due by 15 Dec" });
    expect(glanceFor("today_classes", snap, { ...defaultSlots, horizon: "tomorrow" })).toMatchObject({ figure: "1", text: "class tomorrow · don’t miss CS2101" });
  });
  it("keeps the full view where one figure would mislead: another target, a simulated absence, steps without a single figure", () => {
    expect(glanceFor("recovery", snap, { ...defaultSlots, targetBasisPoints: 8000 })).toBeNull();
    expect(glanceFor("recovery", snap, { ...defaultSlots, skipTomorrow: true })).toBeNull();
    expect(glanceFor("fee_ledger", snap, defaultSlots)).toBeNull();
    expect(glanceFor("skill_gap", snap, defaultSlots)).toBeNull();
  });
});
