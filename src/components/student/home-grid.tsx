"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HOME_PREVIEW_EVENT, homeOrder } from "../../morph/home-rearrange";
import type { Slots } from "../../morph/catalog";
import { arrangeHome, editHome, homeViews, previewHome, type HomeCard, type HomeEdit, type HomeLayout } from "../../morph/home-layout";
import { saveHomeLayoutAction } from "../../app/portal/student/morph/actions";
import { calmMotion } from "../shell/display-settings";
import { RearrangeSwitch, useRearrange } from "./home-rearrange";

export type GridCard = { id: HomeCard; label: string; size: "tile" | "wide"; node: React.ReactNode };

/**
 * Home's board (W-098). The student arranges it (move, pin, hide, reset, and a view: mosaic, two columns, three
 * columns or focus), and with "Rearrange Home as I type" on, it reorders itself under the top search box: the cards
 * the request needs glide to the front and light up, the rest step back. Every move is a FLIP animation of transform
 * only; Reduce motion makes it instant. The arrangement is saved with the account; the preview is never saved.
 */
export function HomeGrid({ cards, initial }: { cards: GridCard[]; initial: HomeLayout }) {
  const [layout, setLayout] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState<{ order: HomeCard[]; wanted: HomeCard[] } | null>(null);
  const [said, setSaid] = useState("");
  const rearrange = useRearrange();
  const available = cards.map((c) => c.id);
  const byId = new Map(cards.map((c) => [c.id, c]));

  // Live preview from the top search box. Only while the switch is on; clearing the box puts Home back.
  useEffect(() => {
    const onPreview = (e: Event) => {
      const slots = (e as CustomEvent<Slots | null>).detail;
      if (!slots || document.documentElement.dataset.rearrange !== "on") { setPreview(null); return; }
      const wanted = homeOrder(slots).filter((c) => available.includes(c)) as HomeCard[];
      if (!wanted.length) { setPreview(null); return; }
      setPreview({ order: previewHome(layout, available, wanted), wanted });
      setSaid(`Home rearranged: ${byId.get(wanted[0])?.label} first, ${wanted.length} related card${wanted.length === 1 ? "" : "s"} highlighted.`);
    };
    window.addEventListener(HOME_PREVIEW_EVENT, onPreview);
    return () => window.removeEventListener(HOME_PREVIEW_EVENT, onPreview);
  });
  // Turning the switch off ends a preview straight away (derived, so no extra render pass).
  const live = rearrange ? preview : null;

  const order = live ? live.order : arrangeHome(layout, available);
  const hidden = available.filter((c) => !order.includes(c));

  // FLIP: remember where each card was, and after every reorder animate it from there to its new place.
  const grid = useRef<HTMLDivElement>(null), last = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const els = [...(grid.current?.querySelectorAll<HTMLElement>(":scope > [data-card]") ?? [])];
    const calm = calmMotion();
    for (const el of els) {
      const now = el.getBoundingClientRect(), was = last.current.get(el.dataset.card!);
      last.current.set(el.dataset.card!, now);
      if (!was || calm) continue;
      const dx = was.left - now.left, dy = was.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 560, easing: "cubic-bezier(.16, 1, .3, 1)" });
    }
  });
  // Scrolling moves every rect; re-measure so the next reorder starts from where cards really are.
  useEffect(() => {
    const measure = () => grid.current?.querySelectorAll<HTMLElement>(":scope > [data-card]").forEach((el) => last.current.set(el.dataset.card!, el.getBoundingClientRect()));
    addEventListener("scroll", measure, { passive: true }); addEventListener("resize", measure);
    return () => { removeEventListener("scroll", measure); removeEventListener("resize", measure); };
  }, []);

  function change(edit: HomeEdit) {
    const next = editHome(layout, available, edit);
    setLayout(next);
    saveHomeLayoutAction(next).catch(() => undefined); // Redis down: the change holds for this visit
  }

  return <section className="home-board2" aria-label="Your Home" data-view={layout.view} data-editing={editing ? "" : undefined} data-live={live ? "" : undefined}>
    <div className="home-board-bar">
      <RearrangeSwitch/>
      {live && <span className="home-live-note" aria-hidden="true"><i/>Arranged for what you’re typing</span>}
      <button type="button" className="home-customize" aria-expanded={editing} aria-controls="home-arrange" onClick={() => setEditing((e) => !e)}>
        {editing ? <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
          : <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/><circle cx="5" cy="4" r="1.7" fill="var(--surface)" stroke="currentColor" strokeWidth="1.4"/><circle cx="11" cy="8" r="1.7" fill="var(--surface)" stroke="currentColor" strokeWidth="1.4"/><circle cx="7" cy="12" r="1.7" fill="var(--surface)" stroke="currentColor" strokeWidth="1.4"/></svg>}
        {editing ? "Done" : "Customize"}</button>
    </div>
    <p className="sr-only" role="status" aria-live="polite">{live ? said : ""}</p>
    {editing && <div className="home-arrange" id="home-arrange" role="group" aria-label="Arrange Home">
      <div className="segmented" role="group" aria-label="View">{homeViews.map((v) => <button key={v.id} type="button" aria-pressed={layout.view === v.id} title={v.hint} onClick={() => change({ action: "view", view: v.id })}>
        <span className={`view-glyph is-${v.id}`} aria-hidden="true"><i/><i/><i/><i/></span>{v.label}</button>)}</div>
      <button type="button" className="ghost-button" onClick={() => change({ action: "reset" })}>Reset Home</button>
      {hidden.length > 0 && <div className="home-hidden" aria-label="Hidden cards" role="group"><span>Hidden:</span>{hidden.map((c) => <button key={c} type="button" className="chip" onClick={() => change({ action: "show", card: c })}>Show {byId.get(c)?.label}</button>)}</div>}
    </div>}
    <div className="home-grid2" ref={grid}>
      {order.map((id, i) => {
        const card = byId.get(id)!, pinned = layout.pinned.includes(id);
        const match = live ? live.wanted.includes(id) : false;
        return <div key={id} className="home-card" data-card={id} data-size={card.size} data-live={live ? (match ? "match" : "dim") : undefined} data-pinned={pinned ? "" : undefined}
          style={{ "--i": i } as React.CSSProperties}>
          {match && <span className="home-match" aria-hidden="true">{live!.wanted.indexOf(id) + 1}</span>}
          {editing && <div className="home-card-tools" role="group" aria-label={`Arrange ${card.label}`}>
            <b>{card.label}</b>
            <button type="button" aria-label={`Move ${card.label} up`} onClick={() => change({ action: "up", card: id })}>↑</button>
            <button type="button" aria-label={`Move ${card.label} down`} onClick={() => change({ action: "down", card: id })}>↓</button>
            <button type="button" aria-pressed={pinned} aria-label={`${pinned ? "Unpin" : "Pin"} ${card.label}`} onClick={() => change({ action: pinned ? "unpin" : "pin", card: id })}>{pinned ? "Unpin" : "Pin"}</button>
            <button type="button" aria-label={`Hide ${card.label}`} onClick={() => change({ action: "hide", card: id })}>Hide</button>
          </div>}
          {card.node}
        </div>;
      })}
    </div>
  </section>;
}
