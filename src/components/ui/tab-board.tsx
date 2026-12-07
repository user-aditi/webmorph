"use client";
import { useState } from "react";

/**
 * Long pages on phones (docs/34 "long pages split into sticky tabs"): a sticky switcher shows one part at a time.
 * Children mark their part with data-panel="id"; wider screens ignore the switcher and show every part, which is
 * why it is a group of pressed buttons rather than a tab list. The CSS for each page names its own panels.
 */
export function TabBoard({ tabs, label, className, initial, children }: { tabs: readonly (readonly [string, string])[]; label: string; className: string; initial?: string; children: React.ReactNode }) {
  const [tab, setTab] = useState(initial && tabs.some(([id]) => id === initial) ? initial : tabs[0][0]);
  return <div className={`tab-board ${className}`} data-tab={tab}>
    <div className="board-tabs" role="group" aria-label={label}>
      {tabs.map(([id, text]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); window.scrollTo({ top: Math.min(scrollY, (document.querySelector<HTMLElement>(".tab-board")?.offsetTop ?? 0) - 120) }); }}>{text}</button>)}
    </div>
    {children}
  </div>;
}
