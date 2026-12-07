"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/**
 * The right column of a composed view (docs/34 phase 3, W-100): the Refine card on top, then the display controls
 * (Save view, density, display, urgency) in their own card. Under 1024 px Refine sits above the steps and the
 * display controls open from "View" as a sheet, so they never cover the phone island or the task pill.
 */
export function ViewDock({ refine, children }: { refine: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false), [narrow, setNarrow] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const mq = matchMedia("(max-width: 1023px)");
    const sync = () => { setNarrow(mq.matches); if (!mq.matches) setOpen(false); };
    sync(); mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); toggle.current?.focus(); } };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);
  const sheet = narrow;
  return <aside className="view-dock" aria-label="View" data-open={open || undefined}>
    <section className="refine-card" aria-labelledby="refine-title">
      <div className="refine-head"><span className="refine-icon" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 1.5l1.6 4.2 4.4.3-3.4 2.8 1.1 4.3L8 10.7 4.3 13.1l1.1-4.3L2 6l4.4-.3z" fill="currentColor"/></svg></span><div><h2 id="refine-title">Refine this view</h2><p>Change what’s here without starting over.</p></div></div>
      {refine}
    </section>
    <div className="dock-refine">
      <button ref={toggle} type="button" className="dock-toggle" aria-expanded={open} aria-controls="dock-panel" onClick={() => setOpen((o) => !o)}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><circle cx="5" cy="4" r="1.7" fill="var(--surface)" stroke="currentColor" strokeWidth="1.4"/><circle cx="11" cy="8" r="1.7" fill="var(--surface)" stroke="currentColor" strokeWidth="1.4"/><circle cx="7" cy="12" r="1.7" fill="var(--surface)" stroke="currentColor" strokeWidth="1.4"/></svg>
        View
      </button>
    </div>
    {sheet && open && <button type="button" className="sheet-scrim dock-scrim" aria-label="Close view settings" tabIndex={-1} onClick={() => setOpen(false)}/>}
    <div id="dock-panel" className="dock-panel" role={sheet ? "dialog" : undefined} aria-label={sheet ? "View settings" : undefined} inert={sheet && !open}>
      {sheet && <div className="dock-sheet-head"><b>View</b><button type="button" className="ghost-button" onClick={() => { setOpen(false); toggle.current?.focus(); }}>Done</button></div>}
      {children}
    </div>
  </aside>;
}

/**
 * The answer card: what the student's records say, one finding per line with its figures in bold and a chip to the
 * page it came from. Phones show the first finding and an "N more" button that opens the rest.
 */
export function BriefCard({ lines }: { lines: { tone: string; text: string; href: string; source: string }[] }) {
  const [open, setOpen] = useState(false);
  return <section className="brief brief-card" aria-label="Summary from your records" data-open={open || undefined}>
    <p className="eyebrow">From your records</p>
    <ul className="brief-lines" id="brief-lines">{lines.map((line, i) => <li key={i} className={line.tone}>
      <span className="dot" aria-hidden="true"/>
      <span>{line.text.split("**").map((part, j) => j % 2 ? <strong key={j}>{part}</strong> : part)} <Link className="source-chip" href={line.href}>{line.source} <span aria-hidden="true">↗</span></Link></span>
    </li>)}</ul>
    {lines.length > 1 && <button type="button" className="brief-more" aria-expanded={open} aria-controls="brief-lines" onClick={() => setOpen((o) => !o)}>{open ? "Show less" : `${lines.length - 1} more`}</button>}
  </section>;
}
