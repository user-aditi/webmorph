"use client";
import { useId, useState } from "react";
import { Icon, type IconName } from "./icon";

export type TabPanel = { id: string; label: string; icon?: IconName; count?: number; hint?: string; content: React.ReactNode };

/** Clearly separated tabs: each tab is a bordered card with icon, label and count, and a "1 of N" cue. */
/** With a title the tab buttons sit to the right of the page title, as the page's own heading row. */
export function Tabs({ panels, label, initial, title }: { panels: TabPanel[]; label: string; initial?: string; title?: React.ReactNode }) {
  const [active, setActive] = useState(initial && panels.some((p) => p.id === initial) ? initial : panels[0].id);
  const prefix = useId();
  const index = panels.findIndex((p) => p.id === active);
  const select = (i: number) => { setActive(panels[i].id); document.getElementById(`${prefix}-${panels[i].id}-tab`)?.focus(); };
  return <div className={title ? "tabs tabs-titled" : "tabs"}>
    <div className={title ? "tabs-head page-heading" : "tabs-head"}>
      {title && <div>{title}</div>}
      <div className="tab-list" role="tablist" aria-label={label}>
        {panels.map((p, i) => <button key={p.id} id={`${prefix}-${p.id}-tab`} type="button" role="tab" aria-selected={active === p.id} aria-controls={`${prefix}-${p.id}`} tabIndex={active === p.id ? 0 : -1}
          onClick={() => setActive(p.id)}
          onKeyDown={(e) => { const n = e.key === "ArrowRight" ? (i + 1) % panels.length : e.key === "ArrowLeft" ? (i + panels.length - 1) % panels.length : e.key === "Home" ? 0 : e.key === "End" ? panels.length - 1 : null; if (n !== null) { e.preventDefault(); select(n); } }}>
          {p.icon && <Icon name={p.icon}/>}<span>{p.label}</span>{p.count !== undefined && <span className="tab-count">{p.count}</span>}
        </button>)}
      </div>
      {!title && <span className="tabs-cue" aria-hidden="true">{index + 1} of {panels.length}</span>}
    </div>
    {panels.map((p) => <section key={p.id} className="tab-panel" role="tabpanel" id={`${prefix}-${p.id}`} aria-labelledby={`${prefix}-${p.id}-tab`} hidden={active !== p.id}>
      {p.hint && <p className="tab-hint">{p.hint}</p>}
      {p.content}
    </section>)}
  </div>;
}
