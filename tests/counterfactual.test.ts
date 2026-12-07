// "What would change this layout" (CLAIMS.md C20): each line is the same request composed again with one cause
// removed, so it states exactly what that cause did.
import { describe, expect, it } from "vitest";
import { compose, whatIf, whatIfText } from "../src/morph/compose";
import { defaultSlots, type Slots } from "../src/morph/catalog";

const week: Slots = { ...defaultSlots, intents: ["week_plan"] };
const none = { pinned: [], hidden: [], weight: {} };

describe("counterfactuals", () => {
  it("names an urgent step and says where it would be without that urgency", () => {
    const cfs = whatIf(week, { assignments: 0.9 }, none, "desktop");
    const signal = cfs.find((c) => c.cause.kind === "signal")!;
    expect(signal.cause).toEqual({ kind: "signal", step: "assignments", urgency: 0.9 });
    expect(signal.moves).toContainEqual({ id: "assignments", from: 2, to: 3 });
    expect(whatIfText(signal)).toBe("If nothing in Coursework due were urgent (now 0.90): Coursework due would be 3rd instead of 2nd; Classes ahead would be 2nd instead of 3rd.");
  });

  it("every move it reports is what composing without that cause actually gives", () => {
    const signals = { assignments: 0.9, standing: 0.95, timeline: 0.8 };
    for (const cf of whatIf(week, signals, none, "desktop")) {
      if (cf.cause.kind !== "urgency") continue;
      const without = compose(week, {}, none, "desktop").steps.map((s) => s.id);
      for (const m of cf.moves) expect(m.to === null ? without.includes(m.id) : without[m.to - 1]).toBe(m.to === null ? false : m.id);
    }
  });

  it("explains what learning did, only when something was learned", () => {
    expect(whatIf(week, {}, none, "desktop").some((c) => c.cause.kind === "learning")).toBe(false);
    const learned = whatIf(week, {}, { pinned: ["tasks"], hidden: [], weight: {} }, "desktop").find((c) => c.cause.kind === "learning")!;
    expect(whatIfText(learned)).toMatch(/^Without what it has learned from you .*Your task list would be 4th instead of 1st/);
  });

  it("says nothing for a cause that changes nothing", () => {
    expect(whatIf({ ...defaultSlots, intents: ["fees"] }, {}, none, "desktop")).toEqual([]);
  });

  it("covers the device: fewer steps on a phone", () => {
    const subject: Slots = { ...defaultSlots, intents: ["subject_focus"], subject: "CS2101" };
    const device = whatIf({ ...subject, intents: ["subject_focus", "week_plan"] }, {}, none, "desktop").find((c) => c.cause.kind === "device");
    expect(device?.moves.some((m) => m.to === null)).toBe(true);
  });
});
