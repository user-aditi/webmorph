"use client";
import { useTransition } from "react";
import { Icon } from "../ui/icon";
import { adjustStepAction } from "../../app/portal/student/morph/actions";
import type { IntentId } from "../../morph/catalog";
import type { Learned } from "../../morph/learned";

/** What this view learned from the student's own feedback, shown where it takes effect, each with an undo. */
export function LearnedNote({ intent, learned }: { intent: IntentId; learned: Learned }) {
  const [pending, start] = useTransition();
  const act = (action: "unhide" | "unpin" | "unorder" | "reset", step: string | null) => start(async () => { await adjustStepAction({ intent, step, action }); });
  return <section className={`learned${learned.recap ? " is-recap" : ""}`} aria-label={learned.heading} aria-busy={pending}>
    <h2><Icon name="spark" width={14} height={14}/>{learned.heading}</h2>
    <ul>{learned.notes.map((n) => <li key={n.key}>
      <span>{n.text}</span>
      {n.undo && <button type="button" className="text-link" disabled={pending} onClick={() => act(n.undo!.action, n.undo!.step)}>{n.undo.label}</button>}
    </li>)}</ul>
    <button type="button" className="ghost-button learned-reset" disabled={pending} onClick={() => act("reset", null)}>Forget all of this</button>
  </section>;
}
