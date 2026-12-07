"use client";
import { useSyncExternalStore, useTransition } from "react";
import { setDisplay } from "../shell/display-settings";

const subscribe = (cb: () => void) => { window.addEventListener("cm:display", cb); return () => window.removeEventListener("cm:display", cb); };
const isOn = () => document.documentElement.dataset.rearrange === "on";
/** Whether "Rearrange Home as I type" is on, kept in step with the remembered display settings. */
export const useRearrange = () => useSyncExternalStore(subscribe, isOn, () => false);

/**
 * "Rearrange Home as I type" (document 32 C2, W-098) as a real switch. Remembered with the account like the other
 * display settings. Home's grid listens to the top search box while it is on.
 */
export function RearrangeSwitch({ compact = false }: { compact?: boolean }) {
  const on = useRearrange();
  const [pending, start] = useTransition();
  return <button type="button" role="switch" aria-checked={on} className={"switch" + (compact ? " is-compact" : "")} disabled={pending}
    onClick={() => start(async () => { await setDisplay({ rearrange: !on }); })}>
    <span className="switch-track" aria-hidden="true"><span className="switch-thumb"/></span>
    <span className="switch-label">Rearrange Home as I type</span>
  </button>;
}
