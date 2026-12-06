import { compose, type Device, type Layout, type Preferences, type Signals } from "./compose";
import { detect } from "./detect";
import type { Slots, StepId } from "./catalog";

/** What the current view would become if the typed follow-up were applied: computed in the browser, before Enter. */
export type LivePreview = {
  order: StepId[];        // the steps of the new layout, in their new order
  leaving: StepId[];      // shown now, gone after the change
  incoming: StepId[];     // not shown now, added by the change (their data loads on Enter)
  moved: StepId[];        // shown now and after, at a different position
  density: Slots["density"]; textScale: Slots["textScale"]; contrast: boolean; urgent: boolean;
  layout: Layout;
};

export type PreviewInputs = { signals: Signals; prefs: Preferences; device: Device; empty: StepId[] };

/**
 * The same deterministic pipeline the server runs (rules `detect()` then `compose()`), applied to the typed
 * follow-up and the current view. The model is never called here; Enter still goes through the server, which may
 * read the request differently when the rules are unsure. Returns null when the text changes nothing.
 */
export function livePreview(text: string, prior: Slots, shown: StepId[], inputs: PreviewInputs): LivePreview | null {
  if (text.trim().length < 3) return null;
  const d = detect(text, prior);
  // Text that is neither a follow-up nor names an objective is left to the server (it may ask to clarify).
  if (d.unsupported || (!d.followUp && !d.slots.intents.length)) return null;
  const layout = compose(d.slots, inputs.signals, inputs.prefs, inputs.device, inputs.empty);
  const order = layout.steps.map((s) => s.id);
  const leaving = shown.filter((id) => !order.includes(id));
  const incoming = order.filter((id) => !shown.includes(id));
  const kept = shown.filter((id) => order.includes(id)), keptAfter = order.filter((id) => shown.includes(id));
  const moved = kept.filter((id, i) => keptAfter[i] !== id);
  const presentation = d.slots.density !== prior.density || d.slots.textScale !== prior.textScale || d.slots.contrast !== prior.contrast || d.slots.urgent !== prior.urgent;
  if (!leaving.length && !incoming.length && !moved.length && !presentation) return null;
  return { order, leaving, incoming, moved, density: d.slots.density, textScale: d.slots.textScale, contrast: d.slots.contrast, urgent: d.slots.urgent, layout };
}
