// Learned preference from dated evidence (CLAIMS.md C9): nudges fade by half every 14 days, carry over to other
// objectives at 30 %, and stay within −1..1.
import { describe, expect, it } from "vitest";
import { CROSS_OBJECTIVE, decay, HALF_LIFE_DAYS, learnedWeights, NUDGE, recentUses } from "../src/morph/engine/learning";
import { compose } from "../src/morph/compose";
import { defaultSlots } from "../src/morph/catalog";

const DAY = 86400000, now = Date.UTC(2026, 11, 6);
const ev = (step: string, delta: number, daysAgo: number, intent = "today") => ({ intent, step, delta, at: now - daysAgo * DAY });

describe("fading preferences", () => {
  it("halve every half-life", () => {
    expect(decay(now, now)).toBe(1);
    expect(decay(now - HALF_LIFE_DAYS * DAY, now)).toBeCloseTo(0.5, 6);
    expect(decay(now - 2 * HALF_LIFE_DAYS * DAY, now)).toBeCloseTo(0.25, 6);
    expect(decay(now - 100 * DAY, now, Infinity)).toBe(1);
  });

  it("a habit the student dropped fades: last month's hides count for less than this week's uses", () => {
    const evidence = [ev("notices", NUDGE.hide, 30), ev("notices", NUDGE.hide, 29), ev("notices", NUDGE.used, 1), ev("notices", NUDGE.used, 0)];
    expect(learnedWeights(evidence, "today", now).notices).toBeGreaterThan(0);
    // Without fading the old hides would still win.
    expect(learnedWeights(evidence, "today", now, Infinity).notices).toBeLessThan(0);
  });

  it("carries over to other objectives at reduced strength", () => {
    const w = learnedWeights([ev("notices", NUDGE.hide, 0, "campus")], "today", now);
    expect(w.notices).toBeCloseTo(NUDGE.hide * CROSS_OBJECTIVE, 6);
  });

  it("stays within −1..1 and drops negligible weights", () => {
    const many = Array.from({ length: 40 }, (_, i) => ev("tasks", NUDGE.up, i / 10));
    expect(learnedWeights(many, "today", now).tasks).toBe(1);
    expect(learnedWeights([ev("tasks", 0.001, 0)], "today", now)).toEqual({});
  });

  it("ignores malformed evidence", () => {
    expect(learnedWeights([{ intent: "today", step: "tasks", delta: Number.NaN, at: now }], "today", now)).toEqual({});
  });

  it("counts recent uses of a step for its objective only", () => {
    const evidence = [ev("timeline", NUDGE.used, 1), ev("timeline", NUDGE.used, 20), ev("timeline", NUDGE.used, 1, "week_plan"), ev("timeline", NUDGE.helpful, 1)];
    expect(recentUses(evidence, "today", "timeline", now)).toBe(1);
  });

  it("a step the student keeps opening moves up in the composed view, by at most about one place", () => {
    const slots = { ...defaultSlots, intents: ["week_plan" as const] };
    const before = compose(slots).steps.map((s) => s.id);
    expect(before).toEqual(["timeline", "next_classes", "assignments", "tasks"]);
    const weight = learnedWeights([0, 1, 2, 3, 4, 5, 6].map((d) => ev("assignments", NUDGE.used, d, "week_plan")), "week_plan", now);
    const after = compose(slots, {}, { pinned: [], hidden: [], weight }).steps.map((s) => s.id);
    expect(after).toEqual(["timeline", "assignments", "next_classes", "tasks"]);
  });

  it("with the 0.20 preference weight, notices a student keeps opening pass the task list in Today", () => {
    const slots = { ...defaultSlots, intents: ["today" as const] };
    expect(compose(slots).steps.map((s) => s.id)).toEqual(["today_classes", "timeline", "tasks", "notices"]);
    const weight = learnedWeights([0, 1, 2, 3, 4, 5, 6].map((d) => ev("notices", NUDGE.used, d, "today")), "today", now);
    const after = compose(slots, {}, { pinned: [], hidden: [], weight }).steps.map((s) => s.id);
    expect(after).toEqual(["today_classes", "timeline", "notices", "tasks"]);
  });
});
