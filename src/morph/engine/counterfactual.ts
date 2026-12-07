// "What would change this layout?" Composition is deterministic, so each cause can be removed and the view
// composed again: the difference is exactly what that cause did. Domain-free; the page words the result.
import { composeWith } from "./compose";
import type { Device, EngineCatalog, EngineSlots, Preferences, Signals } from "./types";

export type Move<S extends string> = { id: S; from: number | null; to: number | null }; // 1-based; null = not shown
export type Cause<S extends string> =
  | { kind: "signal"; step: S; urgency: number }   // this one step's urgency from records
  | { kind: "urgency" }                           // all urgency from records
  | { kind: "learning" }                          // everything learned from the student (pins, hides, order, weights)
  | { kind: "device"; device: Device };           // the same view on another device
export type Counterfactual<S extends string> = { cause: Cause<S>; moves: Move<S>[] };

/** Urgency at or above this is named on its own ("if Coursework due weren't urgent"). */
const NAMED_SIGNAL = 0.6;

export function counterfactuals<I extends string, S extends string>(
  catalog: EngineCatalog<I, S>, slots: EngineSlots<I, S>, signals: Signals<S>, prefs: Preferences<S>, device: Device, emptySteps: S[] = [],
): Counterfactual<S>[] {
  const order = (sig: Signals<S>, p: Preferences<S>, d: Device) => composeWith(catalog, slots, sig, p, d, emptySteps).steps.map((s) => s.id);
  const base = order(signals, prefs, device);
  const diff = (other: S[]): Move<S>[] => {
    const ids = [...new Set([...base, ...other])];
    return ids.map((id) => ({ id, from: pos(base, id), to: pos(other, id) })).filter((m) => m.from !== m.to);
  };
  const out: Counterfactual<S>[] = [];
  const add = (cause: Cause<S>, other: S[]) => { const moves = diff(other); if (moves.length) out.push({ cause, moves }); };

  const named = (Object.entries(signals) as [S, number][])
    .filter(([id, u]) => u >= NAMED_SIGNAL && base.includes(id))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const [step, urgency] of named) add({ kind: "signal", step, urgency }, order({ ...signals, [step]: 0 }, prefs, device));
  add({ kind: "urgency" }, order({}, prefs, device));
  const learned = prefs.pinned.length || prefs.hidden.length || prefs.order?.length || Object.keys(prefs.weight).length;
  if (learned) add({ kind: "learning" }, order(signals, { pinned: [], hidden: [], weight: {} }, device));
  const other: Device = device === "mobile" ? "desktop" : "mobile";
  add({ kind: "device", device: other }, order(signals, prefs, other));
  return out;
}

const pos = <S extends string>(list: S[], id: S) => { const i = list.indexOf(id); return i < 0 ? null : i + 1; };
