"use client";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * The mark, "Arcade m": two campus arches form an ink "m", with one signal dot (kept in step with app/icon.svg).
 * One component, one state at a time, as a class (docs/34 phase 1):
 * - draw: the arches draw in and the dot pops, once per browser session
 * - thinking: the dot breathes while a request is interpreted or composed
 * - hop: the dot hops on a page change
 * - loading: the dot orbits (slow loads)
 * - lost: the second arch folds flat and the dot rolls away (not found)
 * - err: grey dot, no motion (error, AI offline)
 * Hovering the brand shifts the arches (desktop). Reduce motion leaves colour changes only.
 */
export type LogoState = "idle" | "draw" | "thinking" | "hop" | "loading" | "lost" | "err";

export function LogoMark({ size = 30, state = "idle", title }: { size?: number; state?: LogoState; title?: string }) {
  return <svg className={"logo" + (state !== "idle" ? " " + state : "")} width={size} height={size} viewBox="0 0 32 32" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
    <path className="arch a1" d="M6.5 25V15a4.75 4.75 0 0 1 9.5 0v10"/>
    <path className="arch a2" d="M16 15a4.75 4.75 0 0 1 9.5 0v10"/>
    <circle className="ring" cx="25.5" cy="7.5" r="2.4"/>
    <circle className="dot" cx="25.5" cy="7.5" r="2.4"/>
  </svg>;
}

// Busy signal: anything that starts composing (the Ask box, the dock) marks the logo as thinking until the next page.
let busy = false;
const listeners = new Set<() => void>();
export function setComposing(on: boolean) { if (busy !== on) { busy = on; listeners.forEach((l) => l()); } }
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
const useComposing = () => useSyncExternalStore(subscribe, () => busy, () => false);

const DRAWN = "cm-logo-drawn";

/** The brand in the shell: draws in once per session, breathes while composing, hops when the page changes. */
export function Brand({ page, offline = false, ai }: { page: string; offline?: boolean; ai?: string }) {
  const composing = useComposing();
  const [drawing, setDrawing] = useState(false);
  const [hopOn, setHopOn] = useState<string | null>(null);
  const [lastPage, setLastPage] = useState(page);
  // A page change: stop "thinking" and hop once (not on the first render).
  if (lastPage !== page) { setLastPage(page); setHopOn(page); }
  useEffect(() => { setComposing(false); }, [page]);
  useEffect(() => {
    if (sessionStorage.getItem(DRAWN)) return;
    sessionStorage.setItem(DRAWN, "1");
    const start = setTimeout(() => setDrawing(true), 0), stop = setTimeout(() => setDrawing(false), 1800);
    return () => { clearTimeout(start); clearTimeout(stop); };
  }, []);
  useEffect(() => { if (!hopOn) return; const t = setTimeout(() => setHopOn(null), 500); return () => clearTimeout(t); }, [hopOn]);
  const state: LogoState = composing ? "thinking" : drawing ? "draw" : hopOn ? "hop" : offline ? "err" : "idle";
  return <Link className="brand" href="/portal/student" aria-label="CampusMorph home" data-state={state} data-ai={ai}>
    <LogoMark state={state}/><span className="brand-word">Campus<em>Morph</em></span>
  </Link>;
}

/** The brand on sign-in and sign-up: draws in once per session and breathes while signing in (setComposing). */
export function EntryBrand() {
  const composing = useComposing();
  const [drawing, setDrawing] = useState(false);
  useEffect(() => {
    if (sessionStorage.getItem(DRAWN + "-entry")) return;
    sessionStorage.setItem(DRAWN + "-entry", "1");
    const start = setTimeout(() => setDrawing(true), 0), stop = setTimeout(() => setDrawing(false), 1800);
    return () => { clearTimeout(start); clearTimeout(stop); };
  }, []);
  const state: LogoState = composing ? "thinking" : drawing ? "draw" : "idle";
  return <span className="brand entry-brand" data-state={state}><LogoMark size={34} state={state}/><span className="brand-word">Campus<em>Morph</em></span></span>;
}
