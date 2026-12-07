"use client";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import type { Slots } from "../../morph/catalog";
import { HOME_PREVIEW_EVENT, homeAnnouncement, homeOrder, type HomeWidget } from "../../morph/home-rearrange";
import { calmMotion, setDisplay } from "../shell/display-settings";

const labels: Record<HomeWidget, string> = { attendance: "Attendance", exam: "Next exam", cgpa: "CGPA", fees: "Fees", today: "Today", tasks: "Tasks", calendar: "Academic calendar", notices: "Notices", requests: "Service requests" };

const subscribe = (cb: () => void) => { window.addEventListener("cm:display", cb); return () => window.removeEventListener("cm:display", cb); };
const isOn = () => document.documentElement.dataset.rearrange === "on";

/**
 * "Rearrange Home while I type" (document 32 C2), off by default. When on, the top search box sends its live
 * interpretation here; the cards the composed request needs move first and the rest dim. Enter still opens the
 * workspace, and clearing the box puts Home back. Nothing is fetched.
 */
export function HomeRearrange() {
  const on = useSyncExternalStore(subscribe, isOn, () => false);
  const [said, setSaid] = useState(""), [pending, start] = useTransition();
  useEffect(() => {
    const onPreview = (e: Event) => {
      const slots = (e as CustomEvent<Slots | null>).detail;
      const order = slots && isOn() ? homeOrder(slots) : null;
      applyOrder(order);
      setSaid(order ? homeAnnouncement(order, labels) : "");
    };
    window.addEventListener(HOME_PREVIEW_EVENT, onPreview);
    return () => { window.removeEventListener(HOME_PREVIEW_EVENT, onPreview); applyOrder(null); };
  }, []);
  return <>
    <button type="button" className="ghost-button home-rearrange" aria-pressed={on} disabled={pending}
      onClick={() => { const next = !on; if (!next) applyOrder(null); start(async () => { await setDisplay({ rearrange: next }); }); }}>
      Rearrange Home while I type
    </button>
    <p className="sr-only" role="status" aria-live="polite">{said}</p>
  </>;
}

function applyOrder(order: HomeWidget[] | null) {
  const home = document.querySelector<HTMLElement>(".home");
  if (!home) return;
  const widgets = [...home.querySelectorAll<HTMLElement>(".home-widget[data-widget]")];
  const update = () => {
    home.classList.toggle("is-rearranging", Boolean(order));
    for (const el of widgets) {
      const i = order ? order.indexOf(el.dataset.widget as HomeWidget) : -1;
      el.style.order = order ? String(i >= 0 ? i : 50) : "";
      if (order) el.dataset.live = i >= 0 ? "match" : "dim"; else delete el.dataset.live;
    }
  };
  if (calmMotion() || !("startViewTransition" in document)) return update();
  widgets.forEach((el) => { el.style.viewTransitionName = "home-live-" + el.dataset.widget; });
  const t = (document as Document & { startViewTransition: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } }).startViewTransition(update);
  t.ready.catch(() => undefined);
  t.finished.catch(() => undefined).finally(() => widgets.forEach((el) => { el.style.viewTransitionName = ""; }));
}
