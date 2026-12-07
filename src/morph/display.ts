/** The student's remembered display settings: larger text, high contrast, reduced motion, and (W-090) whether Home
 * rearranges itself while they type. `rearrange` is only present when on, so older copies read the same. */
/** `at` is when the student last changed them (ms), so the newer of this browser's cookie and the account copy wins. */
export type Display = { large: boolean; contrast: boolean; calm: boolean; rearrange?: boolean; at?: number };
export const plainDisplay: Display = { large: false, contrast: false, calm: false };
export const DISPLAY_COOKIE = "cm-display";

/** Cookie form ("large,contrast,calm" in any subset, then "t<ms>"), read by the root layout so pages render with it from the start. */
export const displayToCookie = (d: Display) => [d.large && "large", d.contrast && "contrast", d.calm && "calm", d.rearrange && "rearrange", d.at && "t" + Math.round(d.at)].filter(Boolean).join(",");
export function displayFromCookie(value: string | undefined): Display {
  const parts = (value ?? "").split(","), set = new Set(parts);
  const t = parts.find((p) => /^t\d{1,15}$/.test(p));
  return { large: set.has("large"), contrast: set.has("contrast"), calm: set.has("calm"), ...(set.has("rearrange") ? { rearrange: true } : {}), ...(t ? { at: Number(t.slice(1)) } : {}) };
}
/** The more recently changed of two copies (either may be missing). */
export function newerDisplay(a: Display | null, b: Display | null): Display {
  if (!a || !b) return a ?? b ?? plainDisplay;
  return (b.at ?? 0) > (a.at ?? 0) ? b : a;
}
/** Attributes on <html>. */
export const displayAttributes = (d: Display) => ({ "data-text": d.large ? "large" : undefined, "data-contrast": d.contrast ? "high" : undefined, "data-motion": d.calm ? "reduce" : undefined, "data-rearrange": d.rearrange ? "on" : undefined });
