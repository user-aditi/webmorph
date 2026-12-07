"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/icon";
import { calmMotion } from "../shell/display-settings";

export type DeckMode = "deck" | "panes" | "grid";
/** Screen-space rule, measured on the page area in CSS pixels, so split screens and zoom count, not the device. */
export const deckModeFor = (width: number): DeckMode => (width < 600 ? "deck" : width < 1000 ? "panes" : "grid");
export const deckRule = "With under 600 px of page width the steps become a one-at-a-time deck you can swipe; from 600 to 1000 px a step list sits beside the current step; wider pages get the full grid. Width is measured live, so split screens and zoom count.";

/**
 * Lays out the composed steps for the space available: a swipeable one-step deck on phones, a step list
 * with the current step on tablets, and the full grid on desktops. The steps themselves are server-rendered
 * children; this only decides which are visible. Step links (#step-…) anywhere on the page select a step.
 */
export function StepDeck({ steps, initial, className, children }: { steps: { id: string; stage: string }[]; initial: DeckMode; className: string; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null), touch = useRef<{ x: number; y: number } | null>(null);
  const [measured, setMeasured] = useState<DeckMode | null>(null);
  const [current, setCurrent] = useState(0);
  const n = steps.length, at = Math.min(current, n - 1);
  const mode: DeckMode = n < 2 ? "grid" : measured ?? initial;

  useEffect(() => {
    const el = root.current?.closest("main") ?? root.current; if (!el) return;
    const ro = new ResizeObserver(([entry]) => setMeasured(deckModeFor(entry.contentRect.width)));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const go = (i: number) => {
    setCurrent(Math.max(0, Math.min(n - 1, i)));
    requestAnimationFrame(() => {
      const top = root.current?.getBoundingClientRect().top ?? 0;
      if (top < 0 || top > innerHeight * 0.6) root.current?.scrollIntoView({ block: "start", behavior: calmMotion() ? "auto" : "smooth" });
    });
  };

  // Arriving with #step-… (for example from the task pill's Resume) opens that step.
  useEffect(() => {
    const i = steps.findIndex((s) => location.hash === "#step-" + s.id);
    if (i > 0) requestAnimationFrame(() => setCurrent(i));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Step links elsewhere on the page (route list, "Next:" links) select the step instead of jumping to a hidden one.
  useEffect(() => {
    if (mode === "grid") return;
    const onClick = (e: MouseEvent) => {
      const link = (e.target as HTMLElement)?.closest<HTMLAnchorElement>('a[href^="#step-"]');
      const i = link ? steps.findIndex((s) => link.getAttribute("href") === "#step-" + s.id) : -1;
      if (i < 0) return;
      e.preventDefault(); history.replaceState(history.state, "", "#step-" + steps[i].id); go(i);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  });

  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.target as HTMLElement;
      touch.current = mode === "deck" && !t.closest("input, textarea, select, .data-table-wrap, .subject-table-wrap, [data-no-swipe]") ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = touch.current; touch.current = null; if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(at + (dx < 0 ? 1 : -1));
    },
  };

  return <div ref={root} className="step-deck" data-mode={mode} data-current={at} {...swipe}>
    {mode === "deck" && <div className="deck-progress" aria-live="polite">
      <span className="deck-count">Step {at + 1} of {n}</span><b>{steps[at].stage}</b>
      <span className="deck-bar" aria-hidden="true"><span style={{ width: `${((at + 1) / n) * 100}%` }}/></span>
    </div>}
    {mode === "panes" && <nav className="deck-list" aria-label="Steps">
      <ol>{steps.map((s, i) => <li key={s.id} data-step={s.id}><button type="button" aria-current={i === at ? "step" : undefined} onClick={() => go(i)}><span>{i + 1}</span>{s.stage}</button></li>)}</ol>
    </nav>}
    <div className={`${className} deck-track`}>{children}</div>
    {mode === "deck" && <div className="deck-controls">
      <button type="button" className="secondary-button" disabled={at === 0} onClick={() => go(at - 1)}><Icon name="up" width={16} height={16} style={{ transform: "rotate(-90deg)" }}/>Back</button>
      <button type="button" className="primary-button" disabled={at === n - 1} onClick={() => go(at + 1)}>{at < n - 1 ? <>Next: {steps[at + 1].stage}<Icon name="arrow" width={16} height={16}/></> : "Last step"}</button>
    </div>}
  </div>;
}
