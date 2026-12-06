// Deterministic composition: typed slots + live signals + learned preferences → ordered layout.
// Same inputs always produce the same layout. Scoring weights (README §5): (0.45 / 0.25 / 0.15 / 0.10 / 0.05).
// Domain-free: everything domain-specific comes from the catalog argument.
import type { Device, EngineCatalog, EngineSlots, Layout, PlannedStep, Preferences, Signals } from "./types";

const W = { relevance: 0.45, workflow: 0.25, urgency: 0.15, preference: 0.1, device: 0.05 };
const ATTENTION = 0.6;

/** Typed request + live signals + learned preferences → an ordered, sized layout. Pure and deterministic. */
export function composeWith<I extends string, S extends string>(catalog: EngineCatalog<I, S>, slots: EngineSlots<I, S>, signals: Signals<S> = {}, prefs: Preferences<S> = { pinned: [], hidden: [], weight: {} }, device: Device = "desktop", emptySteps: S[] = []): Layout<I, S> {
  const { intents, steps } = catalog;
  const primaryLead = (intent: I) => intents[intent].workflow[0]?.step;
  const chosen = slots.intents.length ? slots.intents : [catalog.fallbackIntent];
  const primary = chosen[0];
  const candidates = new Map<S, PlannedStep<I, S>>();

  chosen.forEach((intent, rank) => {
    const intentWeight = rank === 0 ? 1 : rank === 1 ? 0.75 : 0.6;
    const flow = intents[intent].workflow;
    flow.forEach((stage, index) => {
      const relevance = intentWeight;
      const workflow = 1 - index / Math.max(flow.length, 1) * 0.6;
      const urgency = Math.max(0, Math.min(1, signals[stage.step] ?? 0));
      const preference = Math.max(0, Math.min(1, 0.5 + (prefs.weight[stage.step] ?? 0) / 2 + (prefs.pinned.includes(stage.step) ? 0.5 : 0)));
      const deviceFit = device === "mobile" ? 1 - steps[stage.step].mobileCost : 1;
      const score = W.relevance * relevance + W.workflow * workflow + W.urgency * urgency + W.preference * preference + W.device * deviceFit;
      const existing = candidates.get(stage.step);
      if (!existing || existing.score < score) candidates.set(stage.step, {
        id: stage.step, stage: stage.stage, why: stage.why, intent, score: Number(score.toFixed(3)),
        factors: { relevance, workflow: Number(workflow.toFixed(2)), urgency, preference: Number(preference.toFixed(2)), device: deviceFit },
        size: "half", pinned: prefs.pinned.includes(stage.step),
      });
    });
  });

  const hidden = new Set([...slots.hide, ...prefs.hidden]);

  // "Only" can name a step outside the objective's workflow (a single-action request); it joins as the asked-for step.
  for (const id of slots.only) {
    if (candidates.has(id) || !steps[id]) continue;
    const deviceFit = device === "mobile" ? 1 - steps[id].mobileCost : 1;
    const preference = Math.max(0, Math.min(1, 0.5 + (prefs.weight[id] ?? 0) / 2));
    const urgency = Math.max(0, Math.min(1, signals[id] ?? 0));
    const score = W.relevance + W.workflow + W.urgency * urgency + W.preference * preference + W.device * deviceFit;
    candidates.set(id, { id, stage: steps[id].task ?? steps[id].label, why: "What you asked for, on its own.", intent: primary, score: Number(score.toFixed(3)),
      factors: { relevance: 1, workflow: 1, urgency, preference: Number(preference.toFixed(2)), device: deviceFit }, size: "half", pinned: prefs.pinned.includes(id) });
  }

  // Open-ended objectives have no fixed subject, so the records decide what leads: the most urgent step outside the plan joins it first.
  // Two people asking the same thing can therefore get different layouts.
  let attention: S | null = null;
  if (catalog.triage.includes(primary) && !slots.only.length) {
    const hot = (Object.entries(signals) as [S, number][])
      .filter(([id, u]) => u >= ATTENTION && !candidates.has(id) && !hidden.has(id) && steps[id] && !steps[id].editable)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (hot) {
      const [id, urgency] = hot;
      const preference = Math.max(0, Math.min(1, 0.5 + (prefs.weight[id] ?? 0) / 2));
      const deviceFit = device === "mobile" ? 1 - steps[id].mobileCost : 1;
      const score = W.relevance * 0.75 + W.workflow * 1 + W.urgency * urgency + W.preference * preference + W.device * deviceFit;
      candidates.set(id, { id, stage: "Needs attention", why: `${steps[id].label} added ahead of your plan.`, intent: primary,
        score: Number(score.toFixed(3)), factors: { relevance: 0.75, workflow: 1, urgency, preference: Number(preference.toFixed(2)), device: deviceFit },
        size: "half", pinned: false });
      attention = id;
    }
  }
  let list = [...candidates.values()].filter((s) => !hidden.has(s.id));
  if (slots.only.length) list = list.filter((s) => slots.only.includes(s.id));
  const dropped = [...candidates.keys()].filter((id) => !list.some((s) => s.id === id));

  // A step with nothing in the records (no open items) is left out rather than shown empty,
  // unless it was asked for, pinned, leads the workflow, or the objective keeps empty steps (adding
  // things is the point). It never empties the view.
  const keep = (id: S) => slots.only.includes(id) || prefs.pinned.includes(id) || primaryLead(primary) === id || catalog.keepEmpty.includes(primary);
  let empty = list.filter((s) => emptySteps.includes(s.id) && !keep(s.id)).map((s) => s.id);
  if (empty.length >= list.length) empty = [];
  list = list.filter((s) => !empty.includes(s.id));

  // Sequence: primary workflow order is the backbone (it is the interaction sequence);
  // pinned steps lead; urgent mode lets a high-urgency step jump to the front;
  // secondary-intent steps follow, ordered by score.
  const primaryOrder = intents[primary].workflow.map((s) => s.step);
  const rankOf = (s: PlannedStep<I, S>) => {
    if (s.id === attention) return -1;
    const p = primaryOrder.indexOf(s.id);
    return p >= 0 ? p : 100 - s.score * 10;
  };
  list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || rankOf(a) - rankOf(b) || b.score - a.score || a.id.localeCompare(b.id));
  // A saved order (rank higher / lower) overrides the backbone: the steps it names keep the places they
  // occupy but take the user's sequence. Pinned steps still lead; new steps stay where scoring put them.
  if (prefs.order?.length) {
    const saved = new Map(prefs.order.map((id, i) => [id, i]));
    const movable = list.map((s, i) => ({ s, i })).filter(({ s }) => !s.pinned && saved.has(s.id));
    const sequence = [...movable].sort((a, b) => saved.get(a.s.id)! - saved.get(b.s.id)!);
    movable.forEach(({ i }, k) => { list[i] = sequence[k].s; });
  }
  if (slots.urgent) {
    const hottest = [...list].filter((s) => !steps[s.id].editable).sort((a, b) => b.factors.urgency - a.factors.urgency)[0];
    if (hottest && hottest.factors.urgency >= 0.6 && !hottest.pinned) list = [hottest, ...list.filter((s) => s !== hottest)];
  }

  const limit = device === "mobile" || slots.density === "compact" ? 5 : 6;
  const overflow = list.slice(limit).map((s) => s.id);
  list = list.slice(0, limit);

  // Sizes: first step is the hero; wide components get full rows; adjacent narrow steps pair up on desktop.
  const columns: 1 | 2 = device === "desktop" && slots.textScale !== "large" ? 2 : 1;
  list.forEach((s, i) => { s.size = i === 0 ? "hero" : steps[s.id].wide || columns === 1 ? "wide" : "half"; });
  for (let i = 1; i < list.length; i++) {
    if (list[i].size !== "half") continue;
    const next = list[i + 1];
    if (next?.size === "half") { i++; continue; }
    list[i].size = "wide"; // a lone half-width step would leave a hole
  }

  const meta = intents[primary];
  // One asked-for step is titled by what it does ("Update your resume"), not by the whole objective.
  const single = slots.only.length === 1 && list.length === 1 ? steps[list[0].id] : null;
  const title = single ? single.task ?? single.label : chosen.length > 1 ? chosen.map((i) => intents[i].label).join(" + ") : meta.label;
  return {
    title, summary: meta.summary, primary, intents: chosen, steps: list, dropped: [...dropped, ...overflow], empty,
    mode: slots.urgent ? "urgent" : "calm", density: slots.density, columns,
  };
}
