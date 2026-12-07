"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Icon } from "../ui/icon";
import { readEnded, readTask, sameView, writeTask, type ActiveTask } from "../shell/active-task";

/**
 * "Resume where you left off" lives in the task ribbon (W-100), not in a card. When this tab has no task yet, the
 * task remembered from an earlier visit is put into the ribbon, unless it was ended in this tab.
 */
export function SeedTask({ owner, saved }: { owner: string; saved: Omit<ActiveTask, "owner"> | null }) {
  useEffect(() => {
    if (!saved || readTask()) return;
    const ended = readEnded();
    if (ended && sameView(ended, saved.href)) return;
    writeTask({ ...saved, owner });
  }, [owner, saved]);
  return null;
}

/** Suggested requests with the reason each is suggested. */
export function Suggestions({ items }: { items: { q: string; reason: string }[] }) {
  if (!items.length) return null;
  return <section className="suggested" aria-labelledby="suggested-title">
    <p className="eyebrow" id="suggested-title">Suggested for you</p>
    <ul>{items.map((s) => <li key={s.q}><Link href={`/portal/student?q=${encodeURIComponent(s.q)}`}><Icon name="spark" width={14} height={14}/><b>{s.q}</b><small>{s.reason}</small></Link></li>)}</ul>
  </section>;
}
