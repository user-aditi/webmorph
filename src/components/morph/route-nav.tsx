"use client";
import { useEffect, useState } from "react";

/** Sequential navigation: numbered stages, scroll-spy, progress, and j/k keyboard stepping. */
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
  return <nav className="route-nav" aria-label="Workflow steps">
    <div className="route-progress" aria-hidden="true"><i style={{ width: `${((Math.max(active, seen) + 1) / stages.length) * 100}%` }}/></div>
    <ol>{stages.map((s, i) => <li key={s.id}>
      <a href={"#step-" + s.id} aria-current={i === active ? "step" : undefined} data-seen={i < active || (i <= seen && i !== active)}>
        <span className="n">{i + 1}</span><span><b>{s.stage}</b><small>{s.label}</small></span>
      </a>
    </li>)}</ol>
    <small className="muted" style={{ fontSize: ".72rem" }}>Press <kbd>j</kbd> / <kbd>k</kbd> to move between steps.</small>
  </nav>;
}
