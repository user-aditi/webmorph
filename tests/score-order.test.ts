// The published claim (README §3, CLAIMS.md C1): the weighted score decides the order, within a workflow's real
// dependencies. These tests change one input at a time and check the order moves the way the score says it should.
import { describe, expect, it } from "vitest";
import { compose } from "../src/morph/compose";
import { orderByScore, scoreOf, WEIGHTS } from "../src/morph/engine/compose";
import { defaultSlots, intentIds, intents, type Slots, type StepId } from "../src/morph/catalog";

const slots = (patch: Partial<Slots>): Slots => ({ ...defaultSlots, ...patch });
const ids = (s: Slots, signals = {}, prefs?: Parameters<typeof compose>[2]) => compose(s, signals, prefs).steps.map((x) => x.id);
const noPrefs = { pinned: [], hidden: [], weight: {} };

describe("the score decides the order", () => {
  it("with no live signals, every objective keeps its listed workflow order", () => {
    for (const id of intentIds) {
      if (id === "question" || id === "request_status") continue;
      expect(ids(slots({ intents: [id] }))).toEqual(intents[id].workflow.map((w) => w.step).slice(0, 6));
    }
  });

  it("after the step that answers the request, steps are in descending score order unless a dependency holds one back", () => {
    for (const id of intentIds) {
      const layout = compose(slots({ intents: [id] }), { assignments: 0.9, tasks: 0.8, fee_ledger: 0.9, notices: 1, study_material: 1 });
      const after = new Map(intents[id].workflow.map((w) => [w.step, w.after ?? []]));
      // A "needs attention" step from the records may come first on open-ended objectives; then the answering step.
      const fixed = layout.steps[0].stage === "Needs attention" ? 2 : 1;
      expect(layout.steps[fixed - 1].id).toBe(intents[id].workflow[0].step);
      layout.steps.forEach((step, i) => {
        if (i < fixed) return;
        const later = layout.steps.slice(i + 1).find((s) => s.score > step.score);
        if (!later) return;
        // A higher-scored step placed later must depend on this step or on one before it.
        const before = new Set(layout.steps.slice(0, layout.steps.indexOf(later)).map((s) => s.id));
        expect((after.get(later.id) ?? []).some((d) => before.has(d))).toBe(true);
      });
    }
  });

  it("urgency from records moves a step up: overdue coursework overtakes classes in a week plan", () => {
    const week = slots({ intents: ["week_plan"] });
    expect(ids(week).indexOf("assignments")).toBe(2);
    expect(ids(week, { assignments: 0.9 }).indexOf("assignments")).toBe(1);
  });

  it("study material rises above coursework when the exam is close and nothing is due", () => {
    const exam = slots({ intents: ["exam_prep"] });
    expect(ids(exam, { assignments: 0.9, study_material: 0 })).toEqual(["exam_countdown", "assignments", "study_material", "tasks"]);
    expect(ids(exam, { assignments: 0, study_material: 0.8 })).toEqual(["exam_countdown", "study_material", "assignments", "tasks"]);
  });

  it("a learned preference moves a step: a liked step rises, a disliked one falls", () => {
    const day = slots({ intents: ["today"] });
    expect(ids(day)).toEqual(["today_classes", "timeline", "tasks", "notices"]);
    expect(ids(day, {}, { ...noPrefs, weight: { notices: 1, tasks: -1 } })).toEqual(["today_classes", "timeline", "notices", "tasks"]);
  });

  it("dependencies hold however urgent: the recovery plan never comes before standing, nor the ledger before the summary", () => {
    expect(ids(slots({ intents: ["attendance_recovery"] }), { recovery: 1, standing: 0 }).slice(0, 2)).toEqual(["standing", "recovery"]);
    expect(ids(slots({ intents: ["fees"] }), { fee_ledger: 1, fee_summary: 0 })).toEqual(["fee_summary", "fee_ledger"]);
    expect(ids(slots({ intents: ["placement"] }), { skill_gap: 1, tasks: 1, eligibility: 0 })[0]).toBe("eligibility");
  });

  it("a step from a second objective joins by score, not always at the end", () => {
    const order = ids(slots({ intents: ["coursework", "exam_prep"] }), { exam_countdown: 1 });
    expect(order.indexOf("exam_countdown")).toBeLessThan(order.indexOf("tasks"));
    expect(order[0]).toBe("assignments");
  });

  it("the reported score is the published weighted sum of the reported factors", () => {
    const layout = compose(slots({ intents: ["week_plan", "fees"] }), { assignments: 0.9, fee_summary: 0.4 }, { ...noPrefs, weight: { notices: 0.5 } }, "mobile");
    expect(WEIGHTS).toEqual({ relevance: 0.4, workflow: 0.2, urgency: 0.15, preference: 0.2, device: 0.05 });
    for (const s of layout.steps) expect(s.score).toBeCloseTo(scoreOf(s.factors), 3);
  });
});

describe("catalog dependencies", () => {
  it("name steps of the same workflow, and never form a cycle", () => {
    for (const id of intentIds) {
      const flow = intents[id].workflow;
      const inFlow = new Set<StepId>(flow.map((w) => w.step));
      for (const w of flow) for (const d of w.after ?? []) expect(inFlow.has(d)).toBe(true);
      // Kahn's algorithm: every step can be placed.
      const pending = new Map(flow.map((w) => [w.step, new Set(w.after ?? [])]));
      let progress = true;
      while (pending.size && progress) {
        progress = false;
        for (const [step, deps] of pending) if ([...deps].every((d) => !pending.has(d))) { pending.delete(step); progress = true; }
      }
      expect(pending.size).toBe(0);
    }
  });

  it("fit values are between 0 and 1", () => {
    for (const id of intentIds) for (const w of intents[id].workflow) {
      expect(w.fit ?? 1).toBeGreaterThan(0);
      expect(w.fit ?? 1).toBeLessThanOrEqual(1);
    }
  });

  it("orderByScore breaks a cycle instead of looping", () => {
    const step = (id: string, score: number) => ({ id, score, stage: "", why: "", intent: "x", factors: { relevance: 0, workflow: 0, urgency: 0, preference: 0, device: 0 }, size: "half" as const, pinned: false });
    const out = orderByScore([step("a", 1), step("b", 0.5)], new Map([["a", ["b"]], ["b", ["a"]]]));
    expect(out.map((s) => s.id)).toEqual(["a", "b"]);
  });
});
