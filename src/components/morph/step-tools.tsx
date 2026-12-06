"use client";
import { useTransition } from "react";
import { Icon } from "../ui/icon";
import { adjustStepAction } from "../../app/portal/student/morph/actions";
import type { IntentId, StepId } from "../../morph/catalog";

/** Direct manipulation of the composed layout. Preferences persist per objective and feed the next composition. */
/** shown: the step order on screen, so rank higher / lower can save the student's sequence. */
export function StepTools({ intent, step, pinned, shown, label }: { intent: IntentId; step: StepId; pinned: boolean; shown: { id: StepId; pinned: boolean }[]; label: string }) {
  const [pending, start] = useTransition();
  const act = (action: "pin" | "unpin" | "hide" | "up" | "down") => start(async () => { await adjustStepAction({ intent, step, action, shown: shown.map((s) => s.id) }); });
  // Pinned steps always lead, so arrows that would cross a pinned step have nothing to do.
  const i = shown.findIndex((s) => s.id === step);
  const first = i <= 0 || pinned || shown[i - 1].pinned, last = i === shown.length - 1 || pinned;
  return <div className="step-tools" aria-busy={pending}>
    <button type="button" aria-pressed={pinned} title={pinned ? "Unpin" : "Pin to the top next time"} aria-label={`${pinned ? "Unpin" : "Pin"} ${label}`} onClick={() => act(pinned ? "unpin" : "pin")} disabled={pending}><Icon name="pin" width={16} height={16}/></button>
    <button type="button" title="Rank higher" aria-label={`Rank ${label} higher`} onClick={() => act("up")} disabled={pending || first}><Icon name="up" width={16} height={16}/></button>
    <button type="button" title="Rank lower" aria-label={`Rank ${label} lower`} onClick={() => act("down")} disabled={pending || last}><Icon name="down" width={16} height={16}/></button>
    <button type="button" title="Hide from this workflow" aria-label={`Hide ${label}`} onClick={() => act("hide")} disabled={pending}><Icon name="eyeOff" width={16} height={16}/></button>
  </div>;
}
