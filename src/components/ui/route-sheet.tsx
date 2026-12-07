"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * A side sheet whose open state is the URL (docs/34 phase 4, M8): `?new=…` opens it, closing goes back to `close`.
 * It works without scripts as a panel with a Cancel link; with scripts it takes focus, closes on Escape and gives
 * focus back to the page. On phones it covers the screen.
 */
export function RouteSheet({ title, close, children }: { title: string; close: string; children: React.ReactNode }) {
  const router = useRouter(), panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("input, textarea, select, button")?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") router.push(close, { scroll: false }); };
    document.addEventListener("keydown", esc);
    document.documentElement.classList.add("sheet-lock");
    return () => { document.removeEventListener("keydown", esc); document.documentElement.classList.remove("sheet-lock"); before?.focus?.({ preventScroll: true }); };
  }, [close, router]);
  return <>
    <Link className="route-scrim" href={close} scroll={false} aria-hidden="true" tabIndex={-1}/>
    <div ref={panel} className="route-sheet" role="dialog" aria-modal="true" aria-labelledby="route-sheet-title">
      <div className="route-sheet-head"><h2 id="route-sheet-title">{title}</h2><Link className="ghost-button" href={close} scroll={false}>Cancel</Link></div>
      {children}
    </div>
  </>;
}
