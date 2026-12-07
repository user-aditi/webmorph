"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Icon } from "../ui/icon";
import { adjustStepAction } from "../../app/portal/student/morph/actions";
import type { IntentId, StepId } from "../../morph/catalog";

/**
 * Each step's corner menu (docs/34 phase 3): Pin, Rank higher, Rank lower and Hide. Preferences persist per objective
 * and feed the next composition. shown is the step order on screen, so rank higher / lower can save the sequence.
 * A plain disclosure (button + list of buttons), closed by Escape, a click elsewhere or choosing an action.
 */
export function StepTools({ intent, step, pinned, shown, label }: { intent: IntentId; step: StepId; pinned: boolean; shown: { id: StepId; pinned: boolean }[]; label: string }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const act = (action: "pin" | "unpin" | "hide" | "up" | "down") => start(async () => { setOpen(false); await adjustStepAction({ intent, step, action, shown: shown.map((s) => s.id) }); });
  // Pinned steps always lead, so arrows that would cross a pinned step have nothing to do.
  const i = shown.findIndex((s) => s.id === step);
  const first = i <= 0 || pinned || shown[i - 1].pinned, last = i === shown.length - 1 || pinned;
  const id = `tools-${step}`;
  return <div className="step-tools" ref={root} aria-busy={pending} data-open={open || undefined}>
    {pinned && <span className="step-pinned" title="Pinned"><Icon name="pin" width={13} height={13}/><span className="sr-only">Pinned</span></span>}
    <button ref={button} type="button" className="step-menu-button" aria-expanded={open} aria-controls={id} aria-label={`Options for ${label}`} onClick={() => setOpen((o) => !o)}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="12.5" cy="8" r="1.4"/></svg>
    </button>
    <div className="step-menu" id={id} hidden={!open}>
      <button type="button" aria-pressed={pinned} aria-label={`${pinned ? "Unpin" : "Pin"} ${label}`} onClick={() => act(pinned ? "unpin" : "pin")} disabled={pending}><Icon name="pin" width={15} height={15}/>{pinned ? "Unpin" : "Pin to the top"}</button>
      <button type="button" aria-label={`Rank ${label} higher`} onClick={() => act("up")} disabled={pending || first}><Icon name="up" width={15} height={15}/>Rank higher</button>
      <button type="button" aria-label={`Rank ${label} lower`} onClick={() => act("down")} disabled={pending || last}><Icon name="down" width={15} height={15}/>Rank lower</button>
      <button type="button" aria-label={`Hide ${label}`} onClick={() => act("hide")} disabled={pending}><Icon name="eyeOff" width={15} height={15}/>Hide from this view</button>
    </div>
  </div>;
}
