"use client";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { announceRequest } from "../shell/active-task";
import { Icon } from "../ui/icon";
import { detect } from "../../morph/detect";
import { intents, steps, type IntentId, type StepId } from "../../morph/catalog";
import { livePreview, type LivePreview, type PreviewInputs } from "../../morph/live-preview";
import { decodeSlots, morphHref } from "../../morph/slots";
import { calmMotion } from "../shell/display-settings";

/**
 * A sticky dock on every composed view: the way back to the dashboard and the refine box for follow-ups
 * (the top bar always starts a new task).
 */
export function ViewBar({ view, shown = noSteps, inputs }: { view: string; shown?: StepId[]; inputs?: PreviewInputs }) {
  const router = useRouter();
  const prior = useMemo(() => decodeSlots(view), [view]);
  const [text, setText] = useState(""), [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const root = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  const preview = useMemo(() => (text.trim().length > 2 && prior ? detect(text, prior) : null), [text, prior]);
  // Live transformation: the view re-ranks under the typing, before Enter (same rules and compose() as the server).
  // It waits for a short pause in typing: re-ranking on every key of a fast burst started a view transition per
  // key, and keystrokes typed during those transitions could be lost.
  const [settled, setSettled] = useState("");
  useEffect(() => { const t = setTimeout(() => setSettled(text), text ? 200 : 0); return () => clearTimeout(t); }, [text]);
  const typed = useDeferredValue(settled);
  const live = useMemo(() => (prior && inputs ? livePreview(typed, prior, shown, inputs) : null), [typed, prior, shown, inputs]);
  // Only ever non-null after typing, so this never runs during server rendering.
  const track = live ? document.querySelector<HTMLElement>(".deck-track") : null;
  const liveKey = live ? JSON.stringify([live.order, live.leaving, live.density, live.textScale, live.contrast, live.urgent]) : "";
  useEffect(() => { applyLive(live, shown); }, [liveKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => applyLive(null, shown), [shown]);

  useEffect(() => {
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);

  // The dock rests flat under the title and lifts with a shadow only once it is pinned below the header.
  useEffect(() => {
    const check = () => { const el = bar.current; if (el) setStuck(el.getBoundingClientRect().top <= parseFloat(getComputedStyle(el).top) + 1); };
    check(); window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  // Suggestions follow the view's current state, so each one actually changes something.
  const chips = useMemo(() => {
    if (!prior) return [];
    const list: string[] = [];
    list.push(prior.density === "compact" ? "More space" : "Make it compact");
    list.push(prior.textScale === "large" ? "Smaller text" : "Larger text");
    const add: [IntentId, string][] = [["fees", "Also show my fees"], ["exam_prep", "Also show my exams"], ["attendance_recovery", "Also show attendance"], ["week_plan", "Also plan my week"]];
    for (const [id, label] of add) if (!prior.intents.includes(id) && list.length < 4) list.push(label);
    if (!prior.urgent && list.length < 5) list.push("Make it urgent first");
    return list;
  }, [prior]);

  if (!prior) return null;
  const go = (value: string) => {
    const t = value.trim(); if (!t) return;
    setText(""); setOpen(false);
    const href = morphHref(t, prior);
    announceRequest(href);
    startTransition(() => router.push(href));
  };
  const added = preview?.slots.intents.filter((i) => !prior.intents.includes(i)) ?? [];
  const hidden = preview?.slots.hide.filter((h) => !prior.hide.includes(h)) ?? [];
  const changes = preview ? [
    ...added.map((i) => `Adds ${intents[i].label}`),
    ...hidden.map((h) => `Hides ${steps[h].label.toLowerCase()}`),
    preview.slots.density !== prior.density ? (preview.slots.density === "compact" ? "Compact" : "Comfortable") : null,
    preview.slots.textScale !== prior.textScale ? (preview.slots.textScale === "large" ? "Larger text" : "Normal text") : null,
    preview.slots.contrast !== prior.contrast ? "High contrast" : null,
    preview.slots.urgent && !prior.urgent ? "Urgent first" : null,
    preview.slots.horizon !== prior.horizon ? `Window: ${preview.slots.horizon}` : null,
  ].filter(Boolean) as string[] : [];

  return <div ref={bar} className={stuck ? "viewbar is-stuck" : "viewbar"} role="region" aria-label="View controls">
    <Link className="viewbar-back" href="/portal/student" aria-label="Back to my dashboard"><Icon name="undo" width={15} height={15}/><span>Dashboard</span></Link>
    <div className="viewbar-refine" ref={root}>
      {/* Before the page is interactive, Enter still sends the same request as a plain form. */}
      <form action="/portal/student/morph" method="get" onSubmit={(e) => { e.preventDefault(); go(text); }}>
        <input type="hidden" name="v" value={view ?? ""}/>
        <Icon name="spark" className="viewbar-glyph" width={15} height={15}/>
        <label className="sr-only" htmlFor="refine-input">Refine this view</label>
        <input id="refine-input" name="q" value={text} maxLength={300} autoComplete="off" spellCheck={false}
          onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "Escape") { setOpen(false); setText(""); } }}
          placeholder="Refine this view: “hide notices”, “also show my fees”"/>
        <button className="viewbar-go" disabled={!text.trim() || pending}>{pending ? "Updating…" : "Refine"}</button>
      </form>
      {open && <div className="viewbar-pop" aria-live="polite">
        {live && <p className="viewbar-order"><span className="pop-label">New order</span>{live.order.map((id, i) => <span key={id} data-live={live.incoming.includes(id) ? "incoming" : live.moved.includes(id) ? "moved" : undefined}>{i + 1} {steps[id].label}</span>)}
          {live.leaving.map((id) => <s key={id}>{steps[id].label}</s>)}</p>}
        {changes.length
          ? <><span className="pop-label">Will change</span><span className="viewbar-changes">{changes.map((c) => <span key={c}>{c}</span>)}</span></>
          : <><span className="pop-label">Try</span><span className="viewbar-chips">{chips.map((c) => <button type="button" key={c} onClick={() => go(c)} disabled={pending}>{c}</button>)}</span></>}
      </div>}
    </div>
    {live && track && live.incoming.length > 0 && createPortal(live.incoming.map((id) => <section key={id} className="step step-ghost" data-live="incoming" aria-hidden="true" style={{ order: live.order.indexOf(id) }}>
      <span className="ghost-tag">Adds</span><strong>{steps[id].label}</strong><small>Loads when you press Refine.</small>
    </section>), track)}
  </div>;
}

const noSteps: StepId[] = [];
const viewClasses = /(?:^| )(?:density-\w+|text-large|contrast-high|mode-\w+)(?= |$)/g;

/**
 * Applies (or clears) a live preview on the server-rendered view: CSS order re-ranks the steps and the panes list,
 * leaving steps dim, and density, text size, contrast and urgency classes switch on the view. Animated with a view
 * transition when the browser has one and motion is allowed. Nothing is fetched; Enter commits.
 */
function applyLive(live: LivePreview | null, shown: StepId[]) {
  const morph = document.querySelector<HTMLElement>(".morph"), track = document.querySelector<HTMLElement>(".deck-track");
  if (!morph || !track) return;
  const sections = [...track.querySelectorAll<HTMLElement>("section.step[data-step]:not(.step-ghost)")];
  const items = [...document.querySelectorAll<HTMLElement>(".deck-list li[data-step]")];
  const update = () => {
    track.classList.toggle("is-previewing", Boolean(live));
    for (const el of [...sections, ...items]) {
      const id = el.dataset.step as StepId, i = live ? live.order.indexOf(id) : -1;
      el.style.order = live ? String(i >= 0 ? i : 100 + shown.indexOf(id)) : "";
      if (live) el.dataset.live = i < 0 ? "leaving" : live.moved.includes(id) ? "moved" : "kept"; else delete el.dataset.live;
    }
    morph.dataset.base ??= morph.className;
    const base = morph.dataset.base.replace(viewClasses, "").trim();
    morph.className = live ? `${base} density-${live.density}${live.textScale === "large" ? " text-large" : ""}${live.contrast ? " contrast-high" : ""} mode-${live.urgent ? "urgent" : "calm"}` : morph.dataset.base;
    if (!live) delete morph.dataset.base;
  };
  const motion = !calmMotion() && "startViewTransition" in document;
  if (!motion) return update();
  sections.forEach((el) => { el.style.viewTransitionName = `live-${el.dataset.step}`; });
  // Fast typing skips the previous transition; that is expected, so its rejections are ignored.
  const t = (document as Document & { startViewTransition: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } }).startViewTransition(update);
  t.ready.catch(() => undefined);
  t.finished.catch(() => undefined).finally(() => sections.forEach((el) => { el.style.viewTransitionName = ""; }));
}
