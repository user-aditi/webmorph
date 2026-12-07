// CampusMorph's composition: the generic engine (src/morph/engine) with the student catalog.
// Same inputs always produce the same layout. Scoring weights (README §5): (0.40 / 0.20 / 0.15 / 0.20 / 0.05).
import { intents, steps, type IntentId, type Slots, type StepId } from "./catalog";
import { composeWith } from "./engine/compose";
import { counterfactuals, type Counterfactual } from "./engine/counterfactual";
import type { EngineCatalog, Device, Layout as EngineLayout, PlannedStep as EnginePlannedStep, Preferences as EnginePreferences, Signals as EngineSignals } from "./engine/types";

export type { Device };
export type Preferences = EnginePreferences<StepId>;
export type Signals = EngineSignals<StepId>; // 0..1 urgency per step from live records
export type PlannedStep = EnginePlannedStep<IntentId, StepId>;
export type Layout = EngineLayout<IntentId, StepId>;

/** The student portal as an engine catalog. Open-ended planning lets the records add the most urgent step;
 * planning the week keeps the task step even when there are no tasks, because adding them is the point. */
export const studentCatalog: EngineCatalog<IntentId, StepId> = {
  intents, steps, fallbackIntent: "today", triage: ["week_plan", "today"], keepEmpty: ["week_plan"],
};

export function compose(slots: Slots, signals: Signals = {}, prefs: Preferences = { pinned: [], hidden: [], weight: {} }, device: Device = "desktop", emptySteps: StepId[] = []): Layout {
  return composeWith(studentCatalog, slots, signals, prefs, device, emptySteps);
}

/** What would change this layout: each cause removed in turn and the view composed again (src/morph/engine/counterfactual.ts). */
export function whatIf(slots: Slots, signals: Signals, prefs: Preferences, device: Device, emptySteps: StepId[] = []) {
  return counterfactuals(studentCatalog, slots, signals, prefs, device, emptySteps);
}

const ordinal = (n: number) => n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th");
const place = (n: number | null) => (n === null ? "left out" : ordinal(n));

/** One plain sentence per cause: "If Coursework due weren’t urgent (0.90), it would be 3rd instead of 2nd." */
export function whatIfText(cf: Counterfactual<StepId>): string {
  const moves = cf.moves.slice(0, 3).map((m) => `${steps[m.id].label} would be ${place(m.to)} instead of ${place(m.from)}`);
  const more = cf.moves.length > 3 ? `, and ${cf.moves.length - 3} more would move` : "";
  const list = moves.join("; ") + more;
  switch (cf.cause.kind) {
    case "signal": return `If nothing in ${steps[cf.cause.step].label} were urgent (now ${cf.cause.urgency.toFixed(2)}): ${list}.`;
    case "urgency": return `Without any urgency from your records: ${list}.`;
    case "learning": return `Without what it has learned from you (pins, hides, order, ratings, pages you open): ${list}.`;
    case "device": return `On a ${cf.cause.device === "mobile" ? "phone" : "desktop"}: ${list}.`;
  }
}
