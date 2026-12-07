"use client";
import Link from "next/link";
import { useState } from "react";
import type { Glance } from "../../morph/glance";

/**
 * The phone variant of a step (document 32 C1). Shown only when the deck is in phone mode (measured width, see
 * StepDeck); there it stands in for the full step, which "More" opens in place. Wider layouts ignore it.
 */
export function GlanceStep({ glance, full }: { glance: Glance; full: string }) {
  const [open, setOpen] = useState(false);
  return <div className={`step-glance step-glance-${glance.tone}`} data-variant="glance">
    <b className="step-glance-figure">{glance.figure}</b>
    <p className="step-glance-text">{glance.text}</p>
    <div className="step-glance-actions">
      <Link className="primary-button" href={glance.action.href}>{glance.action.label}</Link>
      <button type="button" className="ghost-button" aria-expanded={open} aria-controls={full}
        onClick={(e) => { const next = !open; setOpen(next); e.currentTarget.closest("section.step")?.classList.toggle("is-expanded", next); }}>{open ? "Less" : "More"}</button>
    </div>
  </div>;
}
