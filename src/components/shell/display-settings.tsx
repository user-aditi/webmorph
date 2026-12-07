"use client";
import { useEffect, useState, useTransition } from "react";
import { setDisplayAction } from "../../app/portal/student/morph/actions";
import { DISPLAY_COOKIE, displayAttributes, displayFromCookie, displayToCookie, type Display } from "../../morph/display";

/** Apply display settings to <html> at once and keep them in this browser's cookie (the root layout reads it);
 * the server action remembers them for the account. */
function apply(d: Display) {
  const html = document.documentElement;
  for (const [name, value] of Object.entries(displayAttributes(d))) { if (value) html.setAttribute(name, value); else html.removeAttribute(name); }
  const value = displayToCookie(d);
  const current = document.cookie.split("; ").find((c) => c.startsWith(DISPLAY_COOKIE + "="))?.slice(DISPLAY_COOKIE.length + 1) ?? "";
  if (current !== value) document.cookie = `${DISPLAY_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
}
const fromHtml = (): Display => { const d = document.documentElement.dataset; return { large: d.text === "large", contrast: d.contrast === "high", calm: d.motion === "reduce", ...(d.rearrange === "on" ? { rearrange: true } : {}) }; };

/** Changes one remembered setting from anywhere (Home's rearrange switch): this page at once, then the account. */
export function setDisplay(patch: Partial<Omit<Display, "at">>) {
  const next = { ...fromHtml(), ...patch, at: Date.now() };
  apply(next);
  window.dispatchEvent(new Event("cm:display"));
  return setDisplayAction({ ...patch, at: next.at });
}

/** True when motion should be kept to a minimum: the system setting or the student's own choice. */
export const calmMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";

/** The account's settings on a browser that has not seen them yet (signed in on a new device). */
export function DisplaySync({ display }: { display: Display }) {
  const value = displayToCookie(display);
  useEffect(() => { apply(displayFromCookie(value)); }, [value]);
  return null;
}

/** A request asked for larger text or high contrast: keep it on for every page until turned off. */
export function RememberDisplay({ patch }: { patch: Partial<Display> }) {
  const key = JSON.stringify(patch);
  useEffect(() => {
    const p = { ...(JSON.parse(key) as Partial<Display>), at: Date.now() };
    apply({ ...fromHtml(), ...p });
    setDisplayAction(p).catch(() => undefined);
  }, [key]);
  return null;
}

const options: { key: "large" | "contrast" | "calm"; label: string }[] = [
  { key: "large", label: "Larger text" },
  { key: "contrast", label: "High contrast" },
  { key: "calm", label: "Reduce motion" },
];

/** Toggles for the remembered display settings. */
export function DisplayToggles({ display }: { display: Display }) {
  const [state, setState] = useState(display), [pending, start] = useTransition();
  // Follow the account's value when the server sends a new one.
  const key = displayToCookie(display), [seen, setSeen] = useState(key);
  if (seen !== key) { setSeen(key); setState(display); }
  return <div className="display-toggles" role="group" aria-label="Display, remembered for your account" aria-busy={pending}>
    {options.map((o) => <button key={o.key} type="button" className="ghost-button" aria-pressed={state[o.key]}
      onClick={() => {
        // Start from what the page shows now: a request may have turned a setting on since this menu rendered.
        const next = { ...fromHtml(), [o.key]: !state[o.key], at: Date.now() }; setState(next); apply(next);
        start(async () => { await setDisplayAction({ [o.key]: next[o.key], at: next.at }); });
      }}>{o.label}</button>)}
  </div>;
}
