"use client";
import { useEffect, useRef } from "react";
import { calmMotion } from "./display-settings";

const GAP = 26, REACH = 170, FPS = 30;

/**
 * The page's background (W-098): a faint grid of dots, like graph paper in a lecture notebook, drifting very slowly.
 * Near the pointer the dots grow a little and warm toward the signal orange. One fixed canvas behind everything,
 * decorative and hidden from assistive technology. It starts when the browser is idle, draws at most 30 frames a
 * second, stops in a hidden tab, and with Reduce motion or on a touch screen it is drawn once and stays still.
 */
export function DotField() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const start = performance.now();
    let w = 0, h = 0, dpr = 1, raf = 0, last = 0, stopped = false;
    const pointer = { x: -999, y: -999, tx: -999, ty: -999, on: false };
    // Touch screens have no pointer to follow, so the field is drawn once and stays still there (saves battery and
    // keeps the main thread free on slower phones), as it does with Reduce motion.
    const quiet = () => calmMotion() || !matchMedia("(hover: hover) and (pointer: fine)").matches;
    const ink = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#16171b";

    const size = () => {
      dpr = Math.min(devicePixelRatio || 1, 2); w = innerWidth; h = innerHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const draw = (t: number) => {
      const still = quiet();
      const s = still ? 0 : (t - start) / 1000;
      const ox = (s * 5) % GAP, oy = (s * 2.5) % GAP; // a slow diagonal drift
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 0.11; ctx.fillStyle = ink; ctx.beginPath();
      for (let x = ox - GAP; x < w + GAP; x += GAP) for (let y = oy - GAP; y < h + GAP; y += GAP) ctx.rect(x - 0.75, y - 0.75, 1.5, 1.5);
      ctx.fill();
      if (still || !pointer.on) return;
      // Ease the glow toward the pointer so it trails softly instead of snapping.
      pointer.x += (pointer.tx - pointer.x) * 0.18; pointer.y += (pointer.ty - pointer.y) * 0.18;
      const x0 = Math.floor((pointer.x - REACH - ox) / GAP) * GAP + ox, y0 = Math.floor((pointer.y - REACH - oy) / GAP) * GAP + oy;
      for (let x = x0; x <= pointer.x + REACH; x += GAP) for (let y = y0; y <= pointer.y + REACH; y += GAP) {
        const d = Math.hypot(x - pointer.x, y - pointer.y); if (d > REACH) continue;
        const k = 1 - d / REACH, e = k * k;
        ctx.globalAlpha = 0.1 + e * 0.5; ctx.fillStyle = e > 0.25 ? "#ff5a1f" : ink;
        const r = 0.9 + e * 1.5; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    const loop = (t: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(loop);
      if (t - last < 1000 / FPS) return;
      last = t; draw(t);
    };
    const run = () => { cancelAnimationFrame(raf); if (quiet()) draw(performance.now()); else if (!document.hidden) raf = requestAnimationFrame(loop); };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (!pointer.on) { pointer.x = e.clientX; pointer.y = e.clientY; }
      pointer.tx = e.clientX; pointer.ty = e.clientY; pointer.on = true;
    };
    const leave = () => { pointer.on = false; };
    const visible = () => { if (document.hidden) cancelAnimationFrame(raf); else run(); };
    const resize = () => { size(); run(); };

    const idle = "requestIdleCallback" in window ? requestIdleCallback : (cb: () => void) => setTimeout(cb, 200);
    idle(() => { if (stopped) return; size(); canvas.dataset.ready = ""; run(); });
    addEventListener("pointermove", move, { passive: true }); document.documentElement.addEventListener("pointerleave", leave);
    addEventListener("resize", resize); document.addEventListener("visibilitychange", visible); addEventListener("cm:display", run);
    return () => {
      stopped = true; cancelAnimationFrame(raf);
      removeEventListener("pointermove", move); document.documentElement.removeEventListener("pointerleave", leave);
      removeEventListener("resize", resize); document.removeEventListener("visibilitychange", visible); removeEventListener("cm:display", run);
    };
  }, []);
  return <canvas ref={ref} className="dot-field" aria-hidden="true"/>;
}
