"use client";
import { useMemo, useSyncExternalStore } from "react";
import { calmMotion } from "./display-settings";

/**
 * The task the student is working through: a composed multi-step view, the step they are on, and the pages its
 * steps come from. Kept in this tab's session storage (request text and step names only, never records), so the
 * header can follow the task across pages and lead back to the same step.
 */
export type ActiveTask = { owner: string; href: string; title: string; steps: { id: string; stage: string; source: string }[]; at: number };

const KEY = "cm-active-task", EVENT = "cm-active-task";
const read = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
export const subscribeTask = (cb: () => void) => { addEventListener(EVENT, cb); addEventListener("storage", cb); return () => { removeEventListener(EVENT, cb); removeEventListener("storage", cb); }; };

export function writeTask(task: ActiveTask | null) {
  try { if (task) sessionStorage.setItem(KEY, JSON.stringify(task)); else sessionStorage.removeItem(KEY); } catch { /* Storage unavailable: no task strip. */ }
  dispatchEvent(new Event(EVENT));
}

export function readTask(): ActiveTask | null {
  const raw = read();
  try { return raw ? JSON.parse(raw) as ActiveTask : null; } catch { return null; }
}

/** The active task for this student, or null (always null during server rendering). */
export function useActiveTask(owner: string): ActiveTask | null {
  const raw = useSyncExternalStore(subscribeTask, read, () => null);
  return useMemo(() => {
    if (!raw) return null;
    try { const t = JSON.parse(raw) as ActiveTask; return t.owner === owner && t.steps?.length ? t : null; } catch { return null; }
  }, [raw, owner]);
}

/** The workspace address of a task at a given step. */
export const taskStepHref = (task: ActiveTask, at = task.at) => `${task.href}#step-${task.steps[Math.min(at, task.steps.length - 1)].id}`;

/** The task view on screen right now (set by the workspace while it shows a task), so the header knows where it is. */
export function markTaskView(href: string | null) {
  if (href) document.documentElement.dataset.taskView = href; else delete document.documentElement.dataset.taskView;
  dispatchEvent(new Event(EVENT));
}
export const readTaskView = () => document.documentElement.dataset.taskView ?? "";

/**
 * Bring a step into view. Deck and panes layouts select the step themselves (one frame later), so this waits a
 * moment; in the grid every step is on the page. A link's own jump is not relied on: it is lost when the header
 * re-renders or when the workspace is reached by client navigation.
 */
let quietUntil = 0;
/** True while a step is being brought into view, when scrolling says nothing about where the student is. */
export const revealing = () => performance.now() < quietUntil;

export function revealStep(id: string) {
  quietUntil = performance.now() + 1500;
  setTimeout(() => requestAnimationFrame(() => {
    const el = document.getElementById("step-" + id);
    if (!el) return;
    const grid = document.querySelector<HTMLElement>(".step-deck")?.dataset.mode === "grid";
    const target = grid ? el : el.closest<HTMLElement>(".step-deck") ?? el;
    target.scrollIntoView({ block: "start", behavior: calmMotion() ? "auto" : "smooth" });
    el.focus({ preventScroll: true });
    // The page may still be growing as later steps stream in, which cuts a smooth scroll short: settle once more.
    setTimeout(() => {
      const want = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      if (Math.abs(target.getBoundingClientRect().top - want) > 24) target.scrollIntoView({ block: "start" });
    }, 900);
  }), 60);
}
