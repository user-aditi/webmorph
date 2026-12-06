"use client";
import { useState, useTransition } from "react";
import { Icon } from "../ui/icon";
import { feedbackAction } from "../../app/portal/student/morph/actions";
import type { IntentId, StepId } from "../../morph/catalog";

/** Helpful / Not quite for the whole layout. What it changed is shown at the top of the view (LearnedNote). */
export function Feedback({ intent, shown }: { intent: IntentId; shown: StepId[] }) {
  const [pending, start] = useTransition(), [sent, setSent] = useState<null | boolean>(null);
  return <section className="feedback" aria-label="Layout feedback">
    <div>
      <strong>{sent === null ? "Was this the right layout?" : sent ? "Thanks. The steps shown here will rank a little higher next time." : "Noted. These steps will rank a little lower next time; add back anything missing with Refine."}</strong>
      <small>Your answer adjusts how this objective is composed for you. Only layout preferences are stored.</small>
    </div>
    <form onSubmit={(e) => e.preventDefault()}>
      <button type="button" className="secondary-button" disabled={pending} aria-pressed={sent === true} onClick={() => { setSent(true); start(async () => { await feedbackAction({ intent, helpful: true, shown }); }); }}><Icon name="thumbUp" width={15} height={15}/>Helpful</button>
      <button type="button" className="secondary-button" disabled={pending} aria-pressed={sent === false} onClick={() => { setSent(false); start(async () => { await feedbackAction({ intent, helpful: false, shown }); }); }}><Icon name="thumbDown" width={15} height={15}/>Not quite</button>
    </form>
  </section>;
}
