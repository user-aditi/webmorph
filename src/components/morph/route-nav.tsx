"use client";
import { useEffect, useState } from "react";

/**
 * The route map (docs/34 phase 3): the composed steps as stations on one line, named by what each step shows.
 * It is the step index on wide pages: scroll-spy marks the current station, stations already passed fill in, and
 * j / k move between steps. Narrower pages use the deck's own index instead (StepDeck).
 */
export function RouteNav({ stages }: { stages: { id: string; stage: string; label: string }[] }) {
  const [active, setActive] = useState(0), [seen, setSeen] = useState(0);
  useEffect(() => {
    const els = stages.map((s) => document.getElementById("step-" + s.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { const i = els.indexOf(e.target as HTMLElement); if (i >= 0) { setActive(i); setSeen((s) => Math.max(s, i)); } }
    }, { rootMargin: "-30% 0px -55% 0px" });
    els.forEach((el) => io.observe(el));
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable=true]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "j" && e.key !== "k") return;
      setActive((cur) => { const next = Math.max(0, Math.min(els.length - 1, cur + (e.key === "j" ? 1 : -1))); els[next]?.scrollIntoView({ block: "start" }); els[next]?.focus({ preventScroll: true }); return next; });
    };
    window.addEventListener("keydown", key);
    return () => { io.disconnect(); window.removeEventListener("keydown", key); };
  }, [stages]);
  const reached = Math.max(active, seen);
  return <nav className="route-map" aria-label="Workflow steps" style={{ "--stations": stages.length, "--p": stages.length > 1 ? reached / (stages.length - 1) : 1 } as React.CSSProperties}>
    <span className="route-line" aria-hidden="true"><i/></span>
    <ol>{stages.map((s, i) => <li key={s.id}>
      <a href={"#step-" + s.id} aria-current={i === active ? "step" : undefined} data-seen={i < reached && i !== active ? "true" : undefined}>
        <span className="n" aria-hidden="true">{i + 1}</span><b>{s.label}</b><small>{s.stage}</small>
      </a>
    </li>)}</ol>
    <small className="route-keys">Press <kbd>j</kbd> / <kbd>k</kbd> to move between steps.</small>
  </nav>;
}
