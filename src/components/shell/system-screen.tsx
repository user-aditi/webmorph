"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LogoMark, type LogoState } from "./logo";
import { SignOutButton } from "../portal/portal-controls";

/**
 * System screens (docs/34 phase 4): not found, error, no student access and loading. Each is one calm card led by the
 * logo in the state that tells what happened. The state is set after mount so its motion plays once (fold and roll for
 * a lost page); with Reduce motion only the colour change remains.
 */
function Scene({ state, delay = 0 }: { state: LogoState; delay?: number }) {
  const [now, setNow] = useState<LogoState>("idle");
  useEffect(() => { const t = setTimeout(() => setNow(state), delay); return () => clearTimeout(t); }, [state, delay]);
  return <span className="sys-logo" aria-hidden="true"><LogoMark size={88} state={now}/></span>;
}

export function NotFoundScreen({ home = "/portal/student", homeLabel = "Home", ask = true }: { home?: string; homeLabel?: string; ask?: boolean }) {
  return <section className="sys-screen" aria-labelledby="sys-title">
    <Scene state="lost" delay={240}/>
    <div className="sys-body">
      <p className="eyebrow">Not found</p>
      <h1 id="sys-title">This page moved on</h1>
      <p>It may have been archived or renamed, or the link is mistyped.</p>
      <div className="sys-actions"><Link className="primary-button" href={home}>{homeLabel}</Link></div>
      {ask && <form className="sys-ask" action="/portal/student" method="get" role="search">
        <label htmlFor="sys-q">Or say what you were trying to do</label>
        <span><input id="sys-q" name="q" autoComplete="off" maxLength={300} placeholder="Try “show my fees”" required/><button className="secondary-button">Morph</button></span>
      </form>}
    </div>
  </section>;
}

export function ErrorScreen({ title, text, retry, home = "/portal/student" }: { title: string; text: string; retry: () => void; home?: string }) {
  const [busy, setBusy] = useState(false);
  return <section className="sys-screen" role="alert" aria-labelledby="sys-title">
    <Scene state="err"/>
    <div className="sys-body">
      <p className="eyebrow">Something went wrong</p>
      <h1 id="sys-title">{title}</h1>
      <p>{text}</p>
      <div className="sys-actions">
        <button type="button" className="primary-button sys-retry" aria-busy={busy} onClick={() => { setBusy(true); retry(); setTimeout(() => setBusy(false), 1500); }}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.5V5h-2.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
          {busy ? "Trying again…" : "Try again"}
        </button>
        <Link className="ghost-button" href={home}>Home</Link>
      </div>
    </div>
  </section>;
}

export function NoAccessScreen() {
  return <section className="sys-screen" aria-labelledby="sys-title">
    <Scene state="err"/>
    <div className="sys-body">
      <p className="eyebrow">Signed in</p>
      <h1 id="sys-title">Student access needed</h1>
      <p>This account has no active student membership. Ask the local project operator to check your access; never send anyone your password.</p>
      <div className="sys-actions"><Link className="primary-button" href="/account-help">Account help</Link><SignOutButton className="ghost-button"/></div>
    </div>
  </section>;
}

/** The logo orbits only once a load has taken over a second, so quick loads show a still skeleton. */
export function SlowLogo() {
  return <span className="sys-orbit" aria-hidden="true"><LogoMark size={28} state="loading"/></span>;
}
