"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Icon } from "../ui/icon";
import { dismissAttentionAction } from "../../app/portal/student/morph/actions";

/**
 * Home leads with what needs attention before the student asks (document 32 D2): the reason from their records,
 * the steps the composed plan will show, one button into it, and "Not now" (hidden for three days).
 */
export function AttentionCard({ item, stages }: { item: { key: string; q: string; headline: string; action: string }; stages: string[] }) {
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  if (gone) return null;
  return <section className="attention-card" aria-labelledby="attention-title" data-attention={item.key}>
    <div className="attention-text">
      <p className="eyebrow"><Icon name="pulse" width={14} height={14}/>Needs your attention</p>
      <h2 id="attention-title">{item.headline}</h2>
      {stages.length > 0 && <p className="attention-plan">Opens a {stages.length}-step plan: {stages.join(" · ")}</p>}
    </div>
    <div className="attention-actions">
      <Link className="primary-button" href={`/portal/student/morph?q=${encodeURIComponent(item.q)}`}>{item.action}<Icon name="arrow" width={16} height={16}/></Link>
      <button type="button" className="ghost-button" disabled={pending} onClick={() => { setGone(true); start(async () => { await dismissAttentionAction({ key: item.key }); }); }}>Not now</button>
    </div>
  </section>;
}
