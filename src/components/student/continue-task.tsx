"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Icon } from "../ui/icon";
import { taskStepHref, useActiveTask, writeTask, type ActiveTask } from "../shell/active-task";
import { clearTaskAction } from "../../app/portal/student/morph/actions";

/**
 * "Continue where you left off": the last multi-step task and the step reached. This tab's task is the most
 * current; otherwise the one remembered from an earlier visit (with when it was last touched).
 */
export function ContinueTask({ owner, saved, savedAgo }: { owner: string; saved: Omit<ActiveTask, "owner"> | null; savedAgo: string | null }) {
  const live = useActiveTask(owner);
  const [pending, start] = useTransition(), [forgotten, setForgotten] = useState(false);
  const task = forgotten ? null : live ?? (saved ? { ...saved, owner } : null);
  if (!task) return null;
  const n = task.steps.length, at = Math.min(task.at, n - 1);
  return <section className="continue" aria-labelledby="continue-title" aria-busy={pending}>
    <div className="continue-text">
      <p className="eyebrow" id="continue-title">Continue where you left off</p>
      <strong>{task.title}</strong>
      <span>Step {at + 1} of {n} · {task.steps[at].stage}{!live && savedAgo ? ` · ${savedAgo}` : ""}</span>
      <ol className="continue-steps" aria-hidden="true">{task.steps.map((s, i) => <li key={s.id} className={i < at ? "done" : i === at ? "here" : undefined}/>)}</ol>
    </div>
    <Link className="primary-button continue-go" href={taskStepHref(task, at)}>Resume<Icon name="arrow" width={16} height={16}/></Link>
    <button type="button" className="task-end" aria-label={`Forget task: ${task.title}`} disabled={pending} onClick={() => { setForgotten(true); writeTask(null); start(async () => { await clearTaskAction(); }); }}><Icon name="close" width={14} height={14}/></button>
  </section>;
}

/** Suggested requests with the reason each is suggested. */
export function Suggestions({ items }: { items: { q: string; reason: string }[] }) {
  if (!items.length) return null;
  return <section className="suggested" aria-labelledby="suggested-title">
    <p className="eyebrow" id="suggested-title">Suggested for you</p>
    <ul>{items.map((s) => <li key={s.q}><Link href={`/portal/student/morph?q=${encodeURIComponent(s.q)}`}><Icon name="spark" width={14} height={14}/><b>{s.q}</b><small>{s.reason}</small></Link></li>)}</ul>
  </section>;
}
