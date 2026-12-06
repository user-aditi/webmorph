// CampusMorph's composition: the generic engine (src/morph/engine) with the student catalog.
// Same inputs always produce the same layout. Scoring weights (README §5): (0.45 / 0.25 / 0.15 / 0.10 / 0.05).
import { intents, steps, type IntentId, type Slots, type StepId } from "./catalog";
import { composeWith } from "./engine/compose";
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
