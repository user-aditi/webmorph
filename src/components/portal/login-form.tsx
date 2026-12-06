"use client";
import { useState } from "react";
import { useHydrated } from "../use-hydrated";

export function LoginForm({ next }: { next: string }) {
  const hydrated=useHydrated();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible,setVisible]=useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const values = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/sign-in/email", { method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: values.get("email"), password: values.get("password") }) });
      if (!response.ok) {
        const wait = Number(response.headers.get("Retry-After"));
        setError(response.status === 429 ? (wait > 90 ? `Too many attempts for this account. Try again in ${Math.ceil(wait / 60)} minutes.` : "Too many attempts. Wait a minute and try again.")
          : response.status === 401 || response.status === 400 ? "The email or password is incorrect."
          : "Sign-in is unavailable right now. Try again shortly.");
        return;
      }
      window.dispatchEvent(new Event("webmorph:session-change"));
      window.location.assign(next); // Full navigation so every server check runs with the new session.
    } catch { setError("Sign-in is unavailable right now. Try again shortly."); }
    finally { setBusy(false); }
  }
  return <form className="workspace-form login-form" onSubmit={submit}>
    {error && <p role="alert" className="form-error">{error}</p>}
    <label>University email<input type="email" name="email" autoComplete="username" maxLength={254} required/></label>
    <label htmlFor="login-password">Password</label><div className="password-field"><input id="login-password" type={visible?"text":"password"} name="password" autoComplete="current-password" minLength={12} maxLength={128} required/><button type="button" className="ghost-button password-toggle" aria-pressed={visible} aria-label={visible?"Hide password":"Show password"} onClick={()=>setVisible(!visible)}>{visible?"Hide":"Show"}</button></div>
    <button className="primary-button" disabled={!hydrated || busy}>{busy ? "Signing in…" : "Sign in"}</button>
  </form>;
}
