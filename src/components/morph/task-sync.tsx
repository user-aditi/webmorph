"use client";
import { useEffect } from "react";
import { markTaskView, readTask, revealing, revealStep, writeTask, type ActiveTask } from "../shell/active-task";

/**
 * Registers a composed multi-step view as the active task and keeps "the step you are on" current: the selected
 * step in the deck or panes layout, or the step nearest the top of the screen in the grid. Returning to the same
 * view keeps the step; any other view starts a new task.
 */
export function TaskSync({ owner, title, steps }: { owner: string; title: string; steps: ActiveTask["steps"] }) {
  const key = steps.map((s) => s.id).join(",");
  useEffect(() => {
    const href = location.pathname + location.search;
    const prior = readTask();
    const fromHash = steps.findIndex((s) => location.hash === "#step-" + s.id);
    const same = prior?.owner === owner && prior.href === href;
    let at = fromHash >= 0 ? fromHash : same ? Math.min(prior.at, steps.length - 1) : 0;
    // The step reached is also kept server-side (debounced), so Home can offer to continue on a later visit.
    let timer: ReturnType<typeof setTimeout> | undefined, dirty = false;
    const flush = () => { clearTimeout(timer); if (dirty && readTask()?.href === href) { dirty = false; fetch("/api/task-position", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ href, title, steps, at }) }).catch(() => undefined); } };
    const persist = () => { dirty = true; clearTimeout(timer); timer = setTimeout(flush, 800); };
    writeTask({ owner, href, title, steps, at }); persist();
    markTaskView(href);
    if (fromHash >= 0) revealStep(steps[fromHash].id); // arriving from "Back to task"
    const set = (i: number) => { if (i >= 0 && i !== at && readTask()?.href === href) { at = i; writeTask({ owner, href, title, steps, at }); persist(); } };

    // Deck and panes: the selected step is on the deck element.
    const deck = document.querySelector<HTMLElement>(".step-deck");
    const mo = new MutationObserver(() => { if (deck && deck.dataset.mode !== "grid") set(Number(deck.dataset.current ?? 0)); });
    if (deck) mo.observe(deck, { attributes: true, attributeFilter: ["data-current", "data-mode"] });
    // Grid: the step whose top has most recently crossed below the header.
    const onScroll = () => {
      if (!deck || deck.dataset.mode !== "grid") return;
      const line = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 128) + 120;
      let i = 0;
      steps.forEach((s, k) => { const el = document.getElementById("step-" + s.id); if (el && el.getBoundingClientRect().top <= line) i = k; });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) i = steps.length - 1; // the end of the page is the last step
      set(i);
    };
    // Step links (the header's Back/Next, the route list, "Next:") name the step directly.
    let jumpedAt = 0; // a step link's own jump is not the student scrolling
    const onHash = () => { set(steps.findIndex((s) => location.hash === "#step-" + s.id)); jumpedAt = performance.now(); };
    const onScrollSettled = () => { if (!revealing() && performance.now() - jumpedAt > 1500) onScroll(); };
    addEventListener("hashchange", onHash);
    addEventListener("scroll", onScrollSettled, { passive: true });
    addEventListener("pagehide", flush);
    return () => { flush(); removeEventListener("pagehide", flush); mo.disconnect(); removeEventListener("scroll", onScrollSettled); removeEventListener("hashchange", onHash); markTaskView(null); };
  }, [owner, title, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
