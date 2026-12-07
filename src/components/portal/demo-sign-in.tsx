"use client";
import { useState } from "react";

/** One-click sign-in as an example student (see services/demo-sign-in), or as a private copy of one (services/demo-copies). */
export function DemoSignIn({ students, next, copies = false }: { students: { key: string; name: string; story: string }[]; next: string; copies?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState("");
  async function signIn(key: string) {
    setBusy(key); setError("");
    try {
      const response = await fetch("/api/demo-sign-in", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
      if (!response.ok) { setError(response.status === 429 ? "Too many attempts. Wait a minute and try again." : "That example student isn’t available. Provision them with npm run portal:provision."); return; }
      window.dispatchEvent(new Event("webmorph:session-change"));
      window.location.assign(next);
    } catch { setError("Sign-in is unavailable right now. Try again shortly."); }
    finally { setBusy(null); }
  }
  return <section className="demo-sign-in" aria-labelledby="demo-title">
    <p id="demo-title" className="demo-title"><span>Or try an example student</span></p>
    {copies && <p className="demo-copy-note">Each click opens your own copy of that student. What you change is yours alone and is removed overnight.</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <div className="demo-people">{students.map((s) => <button key={s.key} type="button" className="demo-person" disabled={!!busy} onClick={() => signIn(s.key)}>
      <span className="demo-avatar" aria-hidden="true">{s.name.split(" ").map((w) => w[0]).join("")}</span>
      <span><span className="sr-only">Sign in as </span><b>{busy === s.key ? "Signing in…" : s.name.split(" ")[0]}</b><span className="sr-only">, example student. </span><small>{s.story}</small></span>
    </button>)}</div>
  </section>;
}
