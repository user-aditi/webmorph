"use client";
import { useState } from "react";

/**
 * Filters a published list as you type (docs/34 phase 4, M5). Items carry data-filter with their searchable text;
 * without scripts every item stays visible. The count is announced politely.
 */
export function ListFilter({ target, label, placeholder }: { target: string; label: string; placeholder: string }) {
  const [q, setQ] = useState(""), [shown, setShown] = useState<number | null>(null);
  function filter(text: string) {
    setQ(text);
    const root = document.getElementById(target);
    if (!root) return;
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    root.querySelectorAll<HTMLElement>("[data-filter]").forEach((el) => {
      const hit = words.every((w) => (el.dataset.filter ?? "").toLowerCase().includes(w));
      el.hidden = !hit; if (hit) n++;
    });
    // A group with nothing left hides its heading too.
    root.querySelectorAll<HTMLElement>("[data-filter-group]").forEach((g) => { g.hidden = !g.querySelector("[data-filter]:not([hidden])"); });
    setShown(words.length ? n : null);
  }
  return <div className="list-filter" role="search">
    <label htmlFor={`${target}-q`}>{label}</label>
    <input id={`${target}-q`} type="search" value={q} onChange={(e) => filter(e.target.value)} placeholder={placeholder} autoComplete="off"/>
    <p className="sr-only" role="status" aria-live="polite">{shown === null ? "" : `${shown} shown`}</p>
    {shown === 0 && <p className="muted">Nothing matches “{q}”.</p>}
  </div>;
}
