"use client";
import { useEffect, useState } from "react";
import { useHydrated } from "../use-hydrated";


async function send(path: string, body: unknown) {
  const response = await fetch(path, { method: "POST", credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(String(response.status));
}

export function SignOutButton({ className = "secondary-button" }: { className?: string }) {
  const hydrated=useHydrated();
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    try { await send("/api/auth/sign-out", {}); } catch { /* Navigate anyway; the server rejects a dead session. */ }
    window.dispatchEvent(new Event("webmorph:session-change"));
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears private client state after sign-out
    window.location.assign("/login");
  }
  return <button type="button" className={className} disabled={!hydrated || busy} onClick={signOut}>{busy ? "Signing out…" : "Sign out"}</button>;
}

/** When the tab regains focus, reload if the session ended or access changed in another tab. */
export function AccessWatcher({ fingerprint }: { fingerprint: string }) {
  useEffect(() => {
    let checking = false;
    async function check() {
      if (checking || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const response = await fetch("/api/me/access", { credentials: "same-origin", cache: "no-store" });
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- session ended elsewhere; drop all private state
        if (response.status === 401) return window.location.assign("/login");
        if (response.ok && (await response.json()).data?.fingerprint !== fingerprint) window.location.reload();
      } catch { /* Offline: keep the page; the next server request rechecks access. */ }
      finally { checking = false; }
    }
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => { window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", check); };
  }, [fingerprint]);
  return null;
}
