"use client";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { HOME_PREVIEW_EVENT, homeCardsFor } from "../../morph/home-rearrange";
import { Icon } from "../ui/icon";
import { detect } from "../../morph/detect";
import { horizonLabels, intents, steps, suggestions, type IntentId } from "../../morph/catalog";
import { morphHref } from "../../morph/slots";
import { boxPage, helpTopics, pagesMatching, wantsHelp } from "../../morph/navigate";
import { classDayQuestion } from "../../morph/day-question";
import { enrolmentQuestion, asTitle } from "../../morph/enrolment";
import type { AiStatus } from "../../morph/server/ai-status";
import { useCurrentView } from "../../morph/current-view";
import { announceRequest } from "./active-task";
import { setComposing } from "./logo";
import { calmMotion } from "./display-settings";

type Recent = { q: string; intent: IntentId };

const aiLabel: Record<AiStatus, string> = {
  on: "AI interpreter on · rules answer first",
  offline: "AI offline · local rules active",
  off: "Local rules only",
};

/** Suggestions that fit the page the student is on; Home and other pages get general ones. */
const contextual: { prefix: string; q: string[] }[] = [
  { prefix: "/portal/student/attendance", q: ["Can I skip tomorrow?", "How do I recover my attendance?"] },
  { prefix: "/portal/student/exams", q: ["Prepare me for my next exam", "Plan my week"] },
  { prefix: "/portal/student/pyqs", q: ["Prepare me for my next exam"] },
  { prefix: "/portal/student/results", q: ["How am I doing?", "Am I eligible for placements?"] },
  { prefix: "/portal/student/placements", q: ["Am I eligible for placements?", "How am I doing?"] },
  { prefix: "/portal/student/fees", q: ["How much fee is pending?", "When is my next fee due?"] },
  { prefix: "/portal/student/subjects", q: ["What coursework is pending?", "Prepare me for my next exam"] },
  { prefix: "/portal/student/timetable", q: ["What’s on today?", "Can I skip tomorrow?"] },
  { prefix: "/portal/student/planner", q: ["Plan my week", "What’s on today?"] },
  { prefix: "/portal/student/requests", q: ["Status of my requests", "How do I get a bonafide certificate?"] },
];
const general = ["Plan my week", "Can I skip tomorrow?", "Prepare me for my next exam"];

/**
 * The Ask pill (docs/34 phase 1): in the bar on tablets and desktops, a full-screen sheet on phones (`sheetOpen`,
 * opened from the island). Ctrl K or "/" opens it anywhere. Every request opens the workspace; page names jump there.
 */
export function CommandBar({ recent, predicted = [], today, ai, saved = [], sheetOpen = false, onOpen, onClose }: { recent: Recent[]; predicted?: { q: string; intent: IntentId; reason: string }[]; today: string; ai: AiStatus; saved?: { name: string; href: string }[]; sheetOpen?: boolean; onOpen?: () => void; onClose?: () => void }) {
  const aiReady = ai === "on";
  const router = useRouter(), path = usePathname(), listId = useId();
  const [query, setQuery] = useState(""), [open, setOpen] = useState(false), [cursor, setCursor] = useState(-1);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null), root = useRef<HTMLDivElement>(null);
  // The top bar always starts a new task in the workspace. On Home it can also rearrange Home while typing (opt-in).
  // Follow-ups to a composed view use the refine box on that page instead.
  const onHome = path === "/portal/student";
  const tries = contextual.find((c) => path.startsWith(c.prefix))?.q ?? general;
  // A finished request leaves the bar; moving to another page never carries old text along.
  // The page identity includes the composed view on screen, so moving from one composed view to another clears it. The
  // view reports itself only after it mounts, which can be after this bar hydrates and the student starts typing; that
  // first report (no view yet, then this page's view) is not a page change, so it keeps the text.
  const view = useCurrentView();
  const [last, setLast] = useState({ path, view });
  if (last.path !== path || last.view !== view) {
    setLast({ path, view });
    if (last.path !== path || last.view !== null) { setQuery(""); setOpen(false); }
  }
  const target = useMemo(() => boxPage(query), [query]);

  // Real-time intent detection: the same deterministic detector the server uses, per keystroke.
  // Weekday class questions and enrolment questions get a direct answer from the student's records.
  const direct = useMemo(() => {
    if (target || query.trim().length < 4) return null;
    const day = classDayQuestion(query, today);
    if (day) return `Your classes on ${day.name}, ${new Date(day.date + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}`;
    const subject = enrolmentQuestion(query);
    return subject ? `Whether ${asTitle(subject)} is one of your subjects` : null;
  }, [query, target, today]);
  const preview = useMemo(() => (query.trim().length > 1 && !target && !direct ? detect(query) : null), [query, target, direct]);
  // Home can rearrange itself under the typing (an opt-in setting, C2): it hears every live interpretation.
  // Page names count too (W-105): "fees" opens Fees on Enter, and until then Home brings its fee cards forward.
  const homeCards = useMemo(() => (onHome ? homeCardsFor(query) : null), [onHome, query]);
  const homeKey = homeCards?.join(",") ?? "";
  useEffect(() => {
    if (onHome) window.dispatchEvent(new CustomEvent(HOME_PREVIEW_EVENT, { detail: homeKey ? homeKey.split(",") : null }));
  }, [onHome, homeKey]);
  // A single-action request previews its one step; anything else previews the objective's workflow.
  const flow = preview?.slots.only.length ? preview.slots.only.map((id) => steps[id].task ?? steps[id].label)
    : preview?.slots.intents.length
    ? intents[preview.slots.intents[0]].workflow.filter((w) => !preview.slots.hide.includes(w.step)).map((w) => w.stage)
    : [];

  type Item = { q: string; note: string; kind: "page" | "saved" | "recent" | "suggested"; href?: string };
  const items = useMemo(() => {
    const seen = new Set<string>(); const list: Item[] = [];
    const needle = query.trim().toLowerCase();
    const add = (item: Item) => { if (!seen.has(item.q.toLowerCase())) { seen.add(item.q.toLowerCase()); list.push(item); } };
    // "help", "support", "I'm stuck": every kind of help at once (W-100); Enter still asks which one is meant.
    const helping = wantsHelp(query);
    if (helping) for (const h of helpTopics) add({ q: h.label, note: h.note, kind: "page", href: h.href });
    for (const p of pagesMatching(query)) add({ q: p.label, note: "Go to page", kind: "page", href: p.href });
    // Saved views (D1) open where the student left them; at most three while nothing is typed.
    for (const v of saved.filter((v) => !needle || v.name.toLowerCase().includes(needle)).slice(0, needle ? 2 : 3))
      add({ q: v.name, note: v.href.includes("#step-") ? "Saved view · where you left it" : "Saved view", kind: "saved", href: v.href });
    // Predicted from the student's records, the time and their habits, each with its reason.
    if (!needle) for (const p of predicted) add({ q: p.q, note: p.reason, kind: "suggested" });
    for (const r of recent) if (!needle || r.q.toLowerCase().includes(needle)) add({ q: r.q, note: intents[r.intent].label, kind: "recent" });
    // Suggestions that fit this page come before the general ones.
    for (const t of tries) if (!needle || t.toLowerCase().includes(needle)) add({ q: t, note: "Suggested here", kind: "suggested" });
    for (const s of suggestions) if (!needle || s.q.toLowerCase().includes(needle) || intents[s.intent].label.toLowerCase().includes(needle)) add({ q: s.q, note: intents[s.intent].label, kind: "suggested" });
    return list.slice(0, helping ? helpTopics.length + 1 : needle ? 5 : 7);
  }, [query, recent, tries, predicted, saved]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable=true]");
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) { e.preventDefault(); onOpen?.(); requestAnimationFrame(() => input.current?.focus()); setOpen(true); }
    };
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", key); document.addEventListener("pointerdown", away);
    return () => { window.removeEventListener("keydown", key); document.removeEventListener("pointerdown", away); };
  }, [onOpen]);
  // The main character (W-098): while the box is empty and not focused, example requests type themselves out in it
  // and erase again. Written straight into one hidden-from-AT span, so it never re-renders the bar. It pauses in a
  // hidden tab or when the box isn't on screen, and Reduce motion leaves the ordinary placeholder.
  const ghost = useRef<HTMLSpanElement>(null);
  const examples = useMemo(() => [...new Set([...tries, ...predicted.map((p) => p.q), ...general, "How much fee is pending?", "Am I eligible for placements?"])], [tries, predicted]);
  useEffect(() => {
    const el = ghost.current, form = el?.closest("form");
    if (!el || !form || calmMotion()) return;
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined;
    const wait = (ms: number) => new Promise<void>((r) => { timer = setTimeout(r, ms); });
    const idle = () => document.hidden || !el.offsetParent || form.matches(":focus-within") || !!input.current?.value;
    form.dataset.ghost = "on";
    (async () => {
      await wait(900);
      for (let i = 0; !stopped; i++) {
        while (!stopped && idle()) await wait(600);
        const text = examples[i % examples.length];
        for (let n = 1; n <= text.length && !stopped; n++) { el.textContent = text.slice(0, n); await wait(45 + Math.random() * 40); }
        await wait(2200);
        for (let n = text.length; n >= 0 && !stopped; n--) { el.textContent = text.slice(0, n); await wait(18); }
        await wait(500);
      }
    })();
    return () => { stopped = true; clearTimeout(timer); delete form.dataset.ghost; };
  }, [examples]);
  // The phone sheet opens with the keyboard up.
  useEffect(() => { if (sheetOpen) input.current?.focus(); }, [sheetOpen]); // focus opens the popover

  function go(text: string) {
    const q = text.trim(); if (!q) return;
    setOpen(false); input.current?.blur(); setQuery(""); onClose?.();
    const page = boxPage(q), href = page ? page.href : morphHref(q);
    if (!page) setComposing(true); // the logo dot breathes until the composed view arrives
    announceRequest(href);
    startTransition(() => router.push(href));
  }
  function choose(item: { q: string; href?: string }) {
    if (item.href) { setOpen(false); setQuery(""); onClose?.(); startTransition(() => router.push(item.href!)); return; }
    go(item.q);
  }
  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setCursor((c) => Math.min(items.length - 1, c + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(-1, c - 1)); }
    else if (e.key === "Escape") { setOpen(false); setCursor(-1); setQuery(""); onClose?.(); }
    else if (e.key === "Enter" && cursor >= 0 && items[cursor]) { e.preventDefault(); choose(items[cursor]); }
  }

  const primary = preview?.slots.intents[0];
  return <div className="command" ref={root}>
    <form role="search" action="/portal/student" method="get" onSubmit={(e) => { e.preventDefault(); go(query); }}>
      <Icon name="spark" className="command-glyph"/>
      <label className="sr-only" htmlFor="morph-input">Tell CampusMorph what you want to do</label>
      <span className="command-field">
      <input id="morph-input" name="q" ref={input} value={query} maxLength={300} autoComplete="off" spellCheck={false}
        placeholder={onHome ? "What are you trying to do?" : "What do you want to get done?"}
        role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={cursor >= 0 ? `${listId}-${cursor}` : undefined}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setCursor(-1); }} onFocus={() => setOpen(true)} onKeyDown={onKey}/>
      <span className="command-ghost" aria-hidden="true"><span className="command-ghost-try">Try</span> <span ref={ghost}/><i/></span>
      </span>
      <kbd aria-hidden="true">Ctrl K</kbd>
      <button className="command-go" data-busy={pending} disabled={!query.trim() || pending} aria-label={pending ? "Composing your view" : "Morph the interface"}>
        {pending ? "Composing…" : <>Morph <Icon name="arrow" width={14} height={14}/></>}
      </button>
    </form>
    {open && <div className="command-pop">
      {target && <div className="preview preview-page" aria-live="polite">
        <div className="preview-head"><span className="pop-label" style={{ padding: 0 }}>Page</span><strong>Go to {target.label}</strong></div>
        <p className="command-note">Press Enter to open the page. Nothing is composed and the AI isn’t used.</p>
      </div>}
      {direct && <div className="preview preview-page" aria-live="polite">
        <div className="preview-head"><span className="pop-label" style={{ padding: 0 }}>Answer</span><strong>{direct}</strong></div>
        <p className="command-note">Answered from your own timetable and enrolment. The AI isn’t used.</p>
      </div>}
      {preview && <div className="preview" aria-live="polite">
        {preview.unsupported ? <p className="command-note" role="alert">{preview.unsupported}</p>
          : primary ? <>
            <div className="preview-head">
              <span className="pop-label" style={{ padding: 0 }}>Detected intent</span>
              <strong>{preview.slots.intents.map((i) => intents[i].label).join(" + ")}</strong>
              <span className="confidence" title="Rule confidence">
                <meter min={0} max={1} low={0.5} high={0.8} optimum={1} value={preview.confidence}/>{Math.round(preview.confidence * 100)}%
              </span>
            </div>
            <div className="preview-flow">{flow.map((stage, i) => <span key={stage}>{i + 1}. {stage}</span>)}</div>
            <div className="preview-flow">
              {preview.slots.subject && <span>Subject {preview.slots.subject}</span>}
              {preview.slots.targetBasisPoints !== 7500 && <span>Target {preview.slots.targetBasisPoints / 100}%</span>}
              {preview.slots.horizon !== "month" && <span>{horizonLabels[preview.slots.horizon]}</span>}
              {preview.slots.skipTomorrow && <span>Simulate skipping tomorrow</span>}
              {preview.slots.urgent && <span>Urgent mode</span>}
              {preview.slots.density === "compact" && <span>Compact</span>}
              {preview.slots.textScale === "large" && <span>Larger text</span>}
              {preview.slots.contrast && <span>High contrast</span>}
              {preview.slots.hide.map((h) => <span key={h}>Hide {steps[h].label.toLowerCase()}</span>)}
            </div>
            {preview.needsModel && <p className="command-note">{aiReady ? "Low rule confidence — the AI interpreter will refine this." : "Low confidence — press Enter to see the closest match."}</p>}
          </> : <p className="command-note">{aiReady ? "No keyword match yet — the AI interpreter will read this when you press Enter." : "Mention attendance, exams, results, placements, fees, coursework or your week."}</p>}
      </div>}
      {items.length > 0 && <div className="pop-section">
        <span className="pop-label" id={listId + "-label"}>{query.trim() ? "Matches" : "Jump back in"}</span>
        <div id={listId} role="listbox" aria-labelledby={listId + "-label"} className="pop-options">{items.map((item, i) => <button type="button" key={item.kind + item.q} id={`${listId}-${i}`} role="option" aria-selected={cursor === i} className="pop-item"
          onPointerMove={(e) => { if (e.pointerType === "mouse" && cursor !== i) setCursor(i); }} onClick={() => choose(item)}>
          <Icon name={item.kind === "recent" ? "undo" : item.kind === "page" ? "arrow" : item.kind === "saved" ? "layers" : "spark"}/>{item.q}<small>{item.note}</small>
        </button>)}</div>
      </div>}
      <p className="ai-state" data-ai={ai}><span className="ai-dot" aria-hidden="true"/>{aiLabel[ai]}</p>
    </div>}
  </div>;
}
