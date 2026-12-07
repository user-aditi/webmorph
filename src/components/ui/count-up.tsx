"use client";
import { useEffect, useRef } from "react";
import { calmMotion } from "../shell/display-settings";

/**
 * M2 count-up (docs/34): the figure is rendered in full on the server, so it is right at first paint and for
 * screen readers; once per browser session it then counts up from zero in tabular digits. Prefix, suffix,
 * decimals and Indian digit grouping are kept. Reduce motion leaves it still.
 */
export function CountUp({ value, ms = 600 }: { value: string; ms?: number }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = el.current, m = value.match(/^(\D*)([\d,]+(?:\.\d+)?)(.*)$/);
    if (!node || !m || calmMotion() || sessionStorage.getItem("cm-counted")) return;
    const [, pre, num, post] = m, target = Number(num.replace(/,/g, "")), places = num.split(".")[1]?.length ?? 0, grouped = num.includes(",");
    const show = (n: number) => { node.textContent = pre + (grouped ? n.toLocaleString("en-IN", { maximumFractionDigits: places }) : n.toFixed(places)) + post; };
    let raf = 0; const start = performance.now();
    const tick = (t: number) => { const p = Math.min(1, (t - start) / ms), eased = 1 - Math.pow(1 - p, 4); show(p < 1 ? (places ? target * eased : Math.round(target * eased)) : target); if (p < 1) raf = requestAnimationFrame(tick); else node.textContent = value; };
    show(0); raf = requestAnimationFrame(tick);
    const done = setTimeout(() => sessionStorage.setItem("cm-counted", "1"), ms);
    return () => { cancelAnimationFrame(raf); clearTimeout(done); node.textContent = value; };
  }, [value, ms]);
  return <span ref={el} className="count">{value}</span>;
}
