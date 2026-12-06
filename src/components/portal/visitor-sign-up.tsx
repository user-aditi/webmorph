"use client";
import { useState } from "react";
import { useHydrated } from "../use-hydrated";

type Story = { key: string; name: string; story: string };
const messages: Record<string, string> = {
  EMAIL_TAKEN: "That email already has an account. Sign in instead, or use another email.",
  TOO_MANY: "Too many accounts were created from this connection. Try again in an hour.",
  FULL: "The demo has reached its visitor limit for today. Use one of the example students instead.",
  INVALID_INPUT: "Check the fields: a name, a valid email and a password of at least 12 characters.",
};

/** Demonstration sign-up: the visitor's own account, starting from a copy of one example student's situation. */
export function VisitorSignUp({ stories, next }: { stories: Story[]; next: string }) {
  const hydrated = useHydrated();
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [visible, setVisible] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const v = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/demo-sign-up", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: v.get("name"), email: v.get("email"), password: v.get("password"), story: v.get("story") }) });
      if (!response.ok) {
        const code = ((await response.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code ?? "";
        setError(messages[code] ?? "Sign-up is unavailable right now. Try again shortly."); return;
      }
      window.dispatchEvent(new Event("webmorph:session-change"));
      window.location.assign(next); // full navigation so every server check runs with the new session
    } catch { setError("Sign-up is unavailable right now. Try again shortly."); }
    finally { setBusy(false); }
  }
  return <form className="workspace-form login-form" onSubmit={submit}>
    {error && <p role="alert" className="form-error">{error}</p>}
    <label>Your name<input name="name" autoComplete="name" maxLength={80} required/></label>
    <label>Email<input type="email" name="email" autoComplete="email" maxLength={254} required/></label>
    <label htmlFor="signup-password">Password (12 characters or more)</label>
    <div className="password-field"><input id="signup-password" type={visible ? "text" : "password"} name="password" autoComplete="new-password" minLength={12} maxLength={128} required/>
      <button type="button" className="ghost-button password-toggle" aria-pressed={visible} aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>{visible ? "Hide" : "Show"}</button></div>
    <fieldset className="story-choice">
      <legend>Start from the situation of</legend>
      {stories.map((s, i) => <label key={s.key} className="story-option"><input type="radio" name="story" value={s.key} defaultChecked={i === 0} required/>
        <span><b>{s.name.split(" ")[0]}</b><small>{s.story}</small></span></label>)}
    </fieldset>
    <button className="primary-button" disabled={!hydrated || busy}>{busy ? "Creating your account…" : "Create account"}</button>
  </form>;
}
