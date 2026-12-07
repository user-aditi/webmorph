"use client";
import { useEffect, useRef, useState } from "react";
import { setComposing } from "../shell/logo";
import { calmMotion } from "../shell/display-settings";

export type Card = { key: string; name: string; programme: string; situation: string; facts: readonly (readonly [string, string])[]; ask: string };

/**
 * The example students as cards (docs/34 phase 2, W-098). Each card names the student and their situation and has
 * its own "Enter as …" link, which signs in (as a private copy when copies are on). The cards no longer flip.
 */
export function StudentCards({ students, next, copies = false }: { students: Card[]; next: string; copies?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState("");
  async function enter(key: string) {
    setBusy(key); setError(""); setComposing(true);
    try {
      const response = await fetch("/api/demo-sign-in", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
      if (!response.ok) { setError(response.status === 429 ? "Too many attempts. Wait a minute and try again." : "That example student isn’t available. Provision them with npm run portal:provision."); setComposing(false); setBusy(null); return; }
      window.dispatchEvent(new Event("webmorph:session-change"));
      window.location.assign(next);
    } catch { setError("Sign-in is unavailable right now. Try again shortly."); setComposing(false); setBusy(null); }
  }
  const tilt = ["-2deg", "1.5deg", "-1deg"];
  return <section className="people" aria-labelledby="people-title">
    <h2 id="people-title" className="sr-only">Example students</h2>
    {error && <p role="alert" className="form-error">{error}</p>}
    <ul className="cards">{students.map((s, i) => {
      const first = s.name.split(" ")[0];
      return <li key={s.key} className="fc" style={{ "--r": tilt[i % 3], "--d": `${0.35 + i * 0.08}s` } as React.CSSProperties}>
        <article className="face front" aria-label={`${s.name}, example student`}>
          <span className="av" aria-hidden="true">{s.name.split(" ").map((w) => w[0]).join("")}</span>
          <span className="who"><b>{first}</b><span className="prog">{s.programme}</span></span>
          <span className="sit">{s.situation}</span>
          <button type="button" className="enter-link" disabled={!!busy} onClick={() => enter(s.key)}>{busy === s.key ? "Opening Home…" : `Enter as ${first}`}<span aria-hidden="true"> →</span></button>
        </article>
      </li>;
    })}</ul>
    {copies && <p className="copynote">Each student opens your own private copy. What you change is yours alone and is removed overnight.</p>}
  </section>;
}

export type Story = { q: string; steps: string[] };
const LABELS = ["Lowest attendance", "Next exam", "Fees due", "CGPA"];

/**
 * Behind the sign-in headline the portal faintly shuffles: a request types itself and four dashboard cards slide into
 * its numbered route, then back. Transforms only; it pauses off screen and in a hidden tab, and stays still with
 * Reduce motion. Decorative: hidden from assistive technology, and it shows labels, not anyone's figures.
 */
export function SigninBackdrop({ stories }: { stories: Story[] }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bg = box.current; if (!bg || !stories.length) return;
    const said = bg.querySelector<HTMLElement>(".said")!, tiles = [...bg.querySelectorAll<HTMLElement>(".bg-tile")];
    let mode: "grid" | "route" = "grid", cur = stories[0], visible = true, stopped = false;
    let geo = { W: 0, H: 0, tw: 0, th: 0 };
    const place = () => {
      const { W, H, tw, th } = geo, gap = 12;
      const x0 = W - (tw * 2 + gap) - W * 0.04, y0 = Math.max(40, H * 0.2);
      tiles.forEach((t, i) => {
        let x: number, y: number;
        const label = t.querySelector<HTMLElement>(".l")!, n = t.querySelector<HTMLElement>(".n")!;
        if (mode === "grid") { x = x0 + (i % 2) * (tw + gap); y = y0 + Math.floor(i / 2) * (th + gap); label.textContent = LABELS[i]; t.classList.remove("first"); }
        else { const k = i; x = W - tw - W * 0.04 - (3 - k) * Math.min(48, W * 0.07); y = Math.max(0, Math.min(y0 - 20, H - tiles.length * (th + 8))) + k * (th + 8); n.textContent = "0" + (k + 1); label.textContent = cur.steps[k] ?? ""; t.classList.toggle("first", k === 0); }
        t.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      });
      bg.classList.toggle("is-route", mode === "route");
    };
    const measure = () => {
      const W = bg.clientWidth, H = bg.clientHeight, tw = Math.min(210, W * 0.42), th = Math.min(64, Math.max(48, H / 6.5));
      geo = { W, H, tw, th }; bg.style.setProperty("--tw", tw + "px"); bg.style.setProperty("--th", th + "px"); place();
    };
    const ro = new ResizeObserver(measure); ro.observe(bg); measure();
    const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; }); io.observe(bg);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = (ms: number) => new Promise<void>((r) => { timer = setTimeout(r, ms); });
    if (calmMotion()) { mode = "route"; said.textContent = `“${cur.q}”`; place(); }
    else (async () => {
      await wait(1400);
      for (let s = 0; !stopped; s++) {
        while (!stopped && (!visible || document.hidden)) await wait(500);
        if (stopped) return;
        cur = stories[s % stories.length];
        for (let i = 1; i <= cur.q.length && !stopped; i++) { said.textContent = "“" + cur.q.slice(0, i); await wait(50); }
        said.textContent += "”"; await wait(500);
        mode = "route"; place(); await wait(3600);
        mode = "grid"; place(); said.textContent = ""; await wait(1800);
      }
    })();
    return () => { stopped = true; clearTimeout(timer); ro.disconnect(); io.disconnect(); };
  }, [stories]);
  return <div className="bgfx" ref={box} aria-hidden="true">
    <span className="said"/>
    {LABELS.map((l) => <div key={l} className="bg-tile"><span className="n"/><span className="l">{l}</span><i/></div>)}
  </div>;
}
