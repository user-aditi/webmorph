"use client";
import { useState } from "react";
import { useHydrated } from "../use-hydrated";
import { setComposing } from "../shell/logo";

/** Student sign-in (docs/34 phase 2): an upright card; the fields shake on a wrong password and the logo breathes while it signs in. */
export function LoginForm({ next }: { next: string }) {
  const hydrated = useHydrated();
  const [error, setError] = useState("");
  const [bad, setBad] = useState(0); // bumped on each failure, so the shake replays
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setComposing(true);
    const values = new FormData(event.currentTarget);
    const fail = (message: string) => { setError(message); setBad((n) => n + 1); setComposing(false); };
    try {
      const response = await fetch("/api/auth/sign-in/email", { method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: values.get("email"), password: values.get("password") }) });
      if (!response.ok) {
        const wait = Number(response.headers.get("Retry-After"));
        fail(response.status === 429 ? (wait > 90 ? `Too many attempts for this account. Try again in ${Math.ceil(wait / 60)} minutes.` : "Too many attempts. Wait a minute and try again.")
          : response.status === 401 || response.status === 400 ? "The email or password is incorrect."
          : "Sign-in is unavailable right now. Try again shortly.");
        return;
      }
      window.dispatchEvent(new Event("webmorph:session-change"));
      window.location.assign(next); // Full navigation so every server check runs with the new session.
    } catch { fail("Sign-in is unavailable right now. Try again shortly."); }
    finally { setBusy(false); }
  }
  return <form className="entry-form" onSubmit={submit} data-bad={bad ? bad % 2 : undefined}>
    <label className="field">University email<input type="email" name="email" autoComplete="username" placeholder="you@student.example" maxLength={254} required/></label>
    <label className="field" htmlFor="login-password">Password</label>
    <span className="field-wrap"><input id="login-password" type={visible ? "text" : "password"} name="password" autoComplete="current-password" placeholder="Your password" minLength={12} maxLength={128} required/>
      <button type="button" className="show" aria-pressed={visible} aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>{visible ? "Hide" : "Show"}</button></span>
    <p className="err" role="alert">{error}</p>
    <button className="entry-button" disabled={!hydrated || busy}>{busy ? "Signing in…" : "Sign in"}</button>
  </form>;
}
