// Deterministic composition: typed slots + live signals + learned preferences → ordered layout.
// Same inputs always produce the same layout. Domain-free: everything domain-specific comes from the catalog.
//
// Order is decided by the score (README §6): relevance 0.40 · workflow position 0.20 · urgency from records 0.15
// · learned preference 0.20 (E-110) · device fit 0.05. The only fixed constraints are a workflow's real dependencies
// (`after`), the step that answers the request leading its objective, pins, a saved rank order, and the
// "needs attention" step on open-ended objectives.
import type {
  Device, EngineCatalog, EngineSlots, EngineStage, Layout, PlannedStep, Preferences, Signals,
} from "./types";

export const WEIGHTS = { relevance: 0.4, workflow: 0.2, urgency: 0.15, preference: 0.2, device: 0.05 } as const;
/** Urgency at or above this lets an outside step join an open-ended plan, or lead in urgent mode. */
const ATTENTION = 0.6;
/** Rank weight of the 1st, 2nd and 3rd objective in a compound request. */
const INTENT_WEIGHT = [1, 0.75, 0.6];

type Factors = PlannedStep<string, string>["factors"];
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const round = (n: number, digits: number) => Number(n.toFixed(digits));

export type Weights = { [K in keyof typeof WEIGHTS]: number };

export function scoreOf(f: Factors, w: Weights = WEIGHTS) {
  return w.relevance * f.relevance + w.workflow * f.workflow + w.urgency * f.urgency
    + w.preference * f.preference + w.device * f.device;
}

/** Typed request + live signals + learned preferences → an ordered, sized layout. Pure and deterministic. */
export function composeWith<I extends string, S extends string>(
  catalog: EngineCatalog<I, S>,
  slots: EngineSlots<I, S>,
  signals: Signals<S> = {},
  prefs: Preferences<S> = { pinned: [], hidden: [], weight: {} },
  device: Device = "desktop",
  emptySteps: S[] = [],
  /** Only the learning-curve simulation passes other weights, to compare settings; the app uses WEIGHTS. */
  weights: Weights = WEIGHTS,
): Layout<I, S> {
  const chosen = slots.intents.length ? slots.intents : [catalog.fallbackIntent];
  const primary = chosen[0];
  const hidden = new Set([...slots.hide, ...prefs.hidden]);

  const { candidates, after } = gatherCandidates(catalog, chosen, signals, prefs, device, weights);
  addAskedForSteps(catalog, slots, primary, candidates, signals, prefs, device, weights);
  const attention = addAttentionStep(catalog, slots, primary, candidates, hidden, signals, prefs, device, weights);

  let list = [...candidates.values()].filter((s) => !hidden.has(s.id));
  if (slots.only.length) list = list.filter((s) => slots.only.includes(s.id));
  const dropped = [...candidates.keys()].filter((id) => !list.some((s) => s.id === id));

  const empty = emptyToLeaveOut(catalog, slots, primary, list, prefs, emptySteps);
  list = list.filter((s) => !empty.includes(s.id));

  list = order(catalog, list, after, attention, catalog.intents[primary].workflow[0]?.step ?? null, prefs, slots.urgent);

  const limit = device === "mobile" || slots.density === "compact" ? 5 : 6;
  const overflow = list.slice(limit).map((s) => s.id);
  list = list.slice(0, limit);

  const columns: 1 | 2 = device === "desktop" && slots.textScale !== "large" ? 2 : 1;
  size(catalog, list, columns);

  // One asked-for step is titled by what it does ("Update your resume"), not by the whole objective.
  const single = slots.only.length === 1 && list.length === 1 ? catalog.steps[list[0].id] : null;
  const title = single ? single.task ?? single.label
    : chosen.length > 1 ? chosen.map((i) => catalog.intents[i].label).join(" + ") : catalog.intents[primary].label;
  return {
    title, summary: catalog.intents[primary].summary, primary, intents: chosen, steps: list,
    dropped: [...dropped, ...overflow], empty,
    mode: slots.urgent ? "urgent" : "calm", density: slots.density, columns,
  };
}

function factorsFor<S extends string>(
  catalog: EngineCatalog<string, S>, id: S, relevance: number, workflow: number,
  signals: Signals<S>, prefs: Preferences<S>, device: Device, pinBoost = true,
): Factors {
  const weight = prefs.weight[id] ?? 0;
  const pinned = pinBoost && prefs.pinned.includes(id) ? 0.5 : 0;
  return {
    relevance: round(relevance, 2),
    workflow: round(workflow, 2),
    urgency: clamp(signals[id] ?? 0),
    preference: round(clamp(0.5 + weight / 2 + pinned), 2),
    device: device === "mobile" ? 1 - catalog.steps[id].mobileCost : 1,
  };
}

function planned<I extends string, S extends string>(
  id: S, stage: string, why: string, intent: I, factors: Factors, pinned: boolean, weights: Weights,
): PlannedStep<I, S> {
  return { id, stage, why, intent, score: round(scoreOf(factors, weights), 3), factors, size: "half", pinned };
}

/** Every step of every chosen objective, scored; a step in several objectives keeps its best score. */
function gatherCandidates<I extends string, S extends string>(
  catalog: EngineCatalog<I, S>, chosen: I[], signals: Signals<S>, prefs: Preferences<S>, device: Device, weights: Weights,
) {
  const candidates = new Map<S, PlannedStep<I, S>>();
  const after = new Map<S, S[]>();
  chosen.forEach((intent, rank) => {
    const flow = catalog.intents[intent].workflow;
    flow.forEach((stage: EngineStage<S>, index) => {
      const relevance = (INTENT_WEIGHT[rank] ?? 0.6) * (stage.fit ?? 1);
      const workflow = 1 - (index / Math.max(flow.length, 1)) * 0.6;
      const factors = factorsFor(catalog, stage.step, relevance, workflow, signals, prefs, device);
      const step = planned(stage.step, stage.stage, stage.why, intent, factors, prefs.pinned.includes(stage.step), weights);
      const existing = candidates.get(stage.step);
      if (!existing || existing.score < step.score) {
        candidates.set(stage.step, step);
        after.set(stage.step, stage.after ?? []);
      }
    });
  });
  return { candidates, after };
}

/** "Only" can name a step outside the objective's workflow (a single-action request); it joins as the asked-for step. */
function addAskedForSteps<I extends string, S extends string>(
  catalog: EngineCatalog<I, S>, slots: EngineSlots<I, S>, primary: I, candidates: Map<S, PlannedStep<I, S>>,
  signals: Signals<S>, prefs: Preferences<S>, device: Device, weights: Weights,
) {
  for (const id of slots.only) {
    if (candidates.has(id) || !catalog.steps[id]) continue;
    const factors = factorsFor(catalog, id, 1, 1, signals, prefs, device, false);
    const meta = catalog.steps[id];
    candidates.set(id, planned(id, meta.task ?? meta.label, "What you asked for, on its own.", primary, factors, prefs.pinned.includes(id), weights));
  }
}

/**
 * Open-ended objectives have no fixed subject, so the records decide what leads: the most urgent step outside
 * the plan joins it first. Two people asking the same thing can therefore get different layouts.
 */
function addAttentionStep<I extends string, S extends string>(
  catalog: EngineCatalog<I, S>, slots: EngineSlots<I, S>, primary: I, candidates: Map<S, PlannedStep<I, S>>,
  hidden: Set<S>, signals: Signals<S>, prefs: Preferences<S>, device: Device, weights: Weights,
): S | null {
  if (!catalog.triage.includes(primary) || slots.only.length) return null;
  const hot = (Object.entries(signals) as [S, number][])
    .filter(([id, u]) => u >= ATTENTION && !candidates.has(id) && !hidden.has(id) && catalog.steps[id] && !catalog.steps[id].editable)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (!hot) return null;
  const [id] = hot;
  const factors = factorsFor(catalog, id, 0.75, 1, signals, prefs, device, false);
  candidates.set(id, planned(id, "Needs attention", `${catalog.steps[id].label} added ahead of your plan.`, primary, factors, false, weights));
  return id;
}

/**
 * A step with nothing in the records (no open items) is left out rather than shown empty, unless it was asked
 * for, pinned, leads the workflow, or the objective keeps empty steps (adding things is the point). It never
 * empties the view.
 */
function emptyToLeaveOut<I extends string, S extends string>(
  catalog: EngineCatalog<I, S>, slots: EngineSlots<I, S>, primary: I, list: PlannedStep<I, S>[],
  prefs: Preferences<S>, emptySteps: S[],
): S[] {
  const lead = catalog.intents[primary].workflow[0]?.step;
  const keep = (id: S) => slots.only.includes(id) || prefs.pinned.includes(id) || lead === id || catalog.keepEmpty.includes(primary);
  const empty = list.filter((s) => emptySteps.includes(s.id) && !keep(s.id)).map((s) => s.id);
  return empty.length >= list.length ? [] : empty;
}

/** Highest score first, never before a step it depends on. Ties break by id so the order is stable. */
export function orderByScore<I extends string, S extends string>(list: PlannedStep<I, S>[], after: Map<S, S[]>) {
  const present = new Set(list.map((s) => s.id));
  const remaining = [...list].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const placed = new Set<S>();
  const out: PlannedStep<I, S>[] = [];
  while (remaining.length) {
    // The best step whose shown prerequisites are already placed. A cycle cannot occur in a valid catalog
    // (tests check this); if one did, the best remaining step goes next rather than looping.
    const index = Math.max(0, remaining.findIndex((s) => (after.get(s.id) ?? []).every((d) => !present.has(d) || placed.has(d))));
    const [next] = remaining.splice(index, 1);
    out.push(next);
    placed.add(next.id);
  }
  return out;
}

/**
 * Sequence: pinned steps lead (in score order), then the "needs attention" step, then the step that answers the
 * request (the primary objective's first stage: "Where you stand", "What you owe"), then the rest by score
 * within dependencies. A saved order (rank higher / lower) overrides the scored order for the steps it names,
 * which keep the places they occupy; urgent mode lets the most time-critical informational step lead.
 */
function order<I extends string, S extends string>(
  catalog: EngineCatalog<I, S>, list: PlannedStep<I, S>[], after: Map<S, S[]>, attention: S | null, answer: S | null,
  prefs: Preferences<S>, urgent: boolean,
) {
  const pinned = orderByScore(list.filter((s) => s.pinned), after);
  const fixed = [attention, answer].flatMap((id) => list.filter((s) => !s.pinned && s.id === id));
  const rest = orderByScore(list.filter((s) => !s.pinned && !fixed.includes(s)), after);
  let result = [...pinned, ...fixed, ...rest];

  if (prefs.order?.length) {
    const saved = new Map(prefs.order.map((id, i) => [id, i]));
    const movable = result.map((s, i) => ({ s, i })).filter(({ s }) => !s.pinned && saved.has(s.id));
    const sequence = [...movable].sort((a, b) => saved.get(a.s.id)! - saved.get(b.s.id)!);
    movable.forEach(({ i }, k) => { result[i] = sequence[k].s; });
  }
  if (urgent) {
    const hottest = [...result].filter((s) => !catalog.steps[s.id].editable).sort((a, b) => b.factors.urgency - a.factors.urgency)[0];
    if (hottest && hottest.factors.urgency >= ATTENTION && !hottest.pinned) result = [hottest, ...result.filter((s) => s !== hottest)];
  }
  return result;
}

/** First step is the hero; wide components get full rows; adjacent narrow steps pair up on desktop. */
function size<I extends string, S extends string>(catalog: EngineCatalog<I, S>, list: PlannedStep<I, S>[], columns: 1 | 2) {
  list.forEach((s, i) => { s.size = i === 0 ? "hero" : catalog.steps[s.id].wide || columns === 1 ? "wide" : "half"; });
  for (let i = 1; i < list.length; i++) {
    if (list[i].size !== "half") continue;
    if (list[i + 1]?.size === "half") { i++; continue; }
    list[i].size = "wide"; // a lone half-width step would leave a hole
  }
}
