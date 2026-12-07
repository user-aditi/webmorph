import type { StepId } from "./catalog";
import type { Layout, Preferences } from "./compose";

/** A remembered change as stored in memory (see `readLearned`). */
export type Change = { action: string; step: StepId | null; at: number };
export type LearnedNote = { key: string; text: string; undo?: { action: "unhide" | "unpin" | "unorder"; step: StepId | null; label: string } };
export type Learned = { heading: string; recap: boolean; notes: LearnedNote[] };

const RECAP_AFTER = 10 * 60 * 1000; // changes older than this were made on an earlier visit

/** "just now", "5 minutes ago", "3 hours ago", "yesterday", "4 days ago". */
export function ago(at: number, now: number): string {
  const m = Math.max(0, Math.round((now - at) / 60000));
  if (m < 2) return "just now";
  if (m < 60) return `${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? "an hour ago" : `${h} hours ago`;
  const d = Math.round(h / 24);
  return d <= 1 ? "yesterday" : `${d} days ago`;
}

/**
 * What the student's own feedback changed in this view, in plain words, each with a way to undo it. Only
 * preferences that actually affect the composed layout are mentioned. Deterministic: the same memory and layout
 * always give the same notes.
 */
export function learnedNotes(prefs: Preferences, changes: Change[], feedback: { helpful: number; notHelpful: number; uses?: Partial<Record<StepId, number>> }, layout: Pick<Layout, "steps" | "dropped">, label: (id: StepId) => string, now: number): Learned | null {
  const when = (step: StepId | null, actions: string[]) => {
    const c = changes.find((x) => x.step === step && actions.includes(x.action));
    return c ? " " + ago(c.at, now) : "";
  };
  const shown = new Set(layout.steps.map((s) => s.id));
  const notes: LearnedNote[] = [];

  for (const id of prefs.hidden) if (!shown.has(id) && layout.dropped.includes(id))
    notes.push({ key: "hide-" + id, text: `${label(id)} is hidden because you hid it${when(id, ["hide"])}.`, undo: { action: "unhide", step: id, label: `Show ${label(id)}` } });
  for (const id of prefs.pinned) if (shown.has(id))
    notes.push({ key: "pin-" + id, text: `${label(id)} comes first because you pinned it${when(id, ["pin"])}.`, undo: { action: "unpin", step: id, label: `Unpin ${label(id)}` } });
  if (prefs.order?.length) {
    const moved = changes.find((x) => x.step && (x.action === "up" || x.action === "down"));
    const text = moved ? `Your order is kept: you moved ${label(moved.step!)} ${moved.action}${" " + ago(moved.at, now)}.` : "Your saved order is kept.";
    notes.push({ key: "order", text, undo: { action: "unorder", step: null, label: "Use the suggested order" } });
  }
  for (const s of layout.steps) {
    const n = feedback.uses?.[s.id] ?? 0;
    if (n >= 2) notes.push({ key: "used-" + s.id, text: `${label(s.id)} ranks a little higher because you opened it ${n} times in the last two weeks.` });
  }
  const { helpful, notHelpful } = feedback;
  if (helpful || notHelpful) {
    const parts = [helpful ? `helpful ${helpful === 1 ? "once" : helpful + " times"}` : "", notHelpful ? `“not quite” ${notHelpful === 1 ? "once" : notHelpful + " times"}` : ""].filter(Boolean).join(" and ");
    const effect = helpful > notHelpful ? "the steps it showed rank a little higher" : helpful < notHelpful ? "the steps it showed rank a little lower" : "the two balance out";
    notes.push({ key: "feedback", text: `You rated this layout ${parts}, so ${effect}. Older ratings count for less: half after two weeks.` });
  }
  if (!notes.length) return null;

  const newest = changes.reduce((t, c) => Math.max(t, c.at), 0);
  const recap = !newest || now - newest > RECAP_AFTER; // preferences with no dated change are older still
  return { heading: recap ? "Since your last visit" : "Remembered for next time", recap, notes };
}
