"use client";
import { useRef, useState } from "react";
import { useHydrated } from "../use-hydrated";
import { setComposing } from "../shell/logo";

type Story = { key: string; name: string; story: string; programme: string; situation: string };
const messages: Record<string, string> = {
  EMAIL_TAKEN: "That email already has an account. Sign in instead, or use another email.",
  TOO_MANY: "Too many accounts were created from this connection. Try again in an hour.",
  FULL: "The demo has reached its visitor limit. Use one of the example students instead.",
  INVALID_INPUT: "Check the fields: a name, a valid email and a password of at least 12 characters.",
};
const stepNames = ["Pick a situation", "You", "Password"] as const;

/** How strong a password looks, 0–3, from length and variety only (the server enforces 12 characters). */
export function strength(pw: string) {
  if (pw.length < 12) return pw.length ? 0 : -1;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  return pw.length >= 16 && kinds >= 3 ? 3 : pw.length >= 14 || kinds >= 3 ? 2 : 1;
}
const strengthText = ["Too short: 12 characters or more", "Long enough", "Good", "Strong"];

/**
 * Demonstration sign-up (docs/34 phase 2) as a three-step builder: pick a situation, say who you are, choose a
 * password. A live ID card fills in as you go. The account starts from a private copy of that student's records.
 */
export function VisitorSignUp({ stories, next }: { stories: Story[]; next: string }) {
  const hydrated = useHydrated();
  const [step, setStep] = useState(0);
  const [story, setStory] = useState(stories[0]?.key ?? ""), [name, setName] = useState(""), [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [visible, setVisible] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const chosen = stories.find((s) => s.key === story) ?? stories[0];
  const level = strength(password);

  const go = (to: number) => { setError(""); setStep(to); requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[data-step-first]")?.focus()); };
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    if (step < 2) { go(step + 1); return; }
    setBusy(true); setError(""); setComposing(true);
    try {
      const response = await fetch("/api/demo-sign-up", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, story }) });
      if (!response.ok) {
        const code = ((await response.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code ?? "";
        setError(messages[code] ?? "Sign-up is unavailable right now. Try again shortly."); setComposing(false);
        if (code === "EMAIL_TAKEN") setStep(1);
        return;
      }
      window.dispatchEvent(new Event("webmorph:session-change"));
      window.location.assign(next); // full navigation so every server check runs with the new session
    } catch { setError("Sign-up is unavailable right now. Try again shortly."); setComposing(false); }
    finally { setBusy(false); }
  }

  return <div className="builder">
    <ol className="builder-steps" aria-label="Steps" style={{ "--at": step } as React.CSSProperties}>
      {stepNames.map((n, i) => <li key={n} aria-current={i === step ? "step" : undefined} data-done={i < step || undefined}><span className="bs-n">{i + 1}</span>{n}</li>)}
    </ol>
    <div className="builder-body">
      <aside className="id-card" aria-label="Your demo student card">
        <span className="id-eyebrow">Demo student card</span>
        <span className="av" aria-hidden="true">{(name.trim() || chosen?.name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
        <b className="id-name">{name.trim() || "Your name"}</b>
        <span className="id-mail">{email.trim() || "you@example.com"}</span>
        <span className="id-story"><span>{chosen?.programme}</span><span>{chosen?.situation}</span></span>
        <span className="id-from">Starts from a private copy of {chosen?.name.split(" ")[0]}’s records</span>
      </aside>
      <form ref={form} className="entry-form builder-form" onSubmit={submit} aria-labelledby="signup-title">
        {error && <p role="alert" className="err">{error}</p>}
        {step === 0 && <fieldset className="story-tiles" key="s0">
          <legend>Start from the situation of</legend>
          {stories.map((s, i) => <label key={s.key} className="story-tile"><input type="radio" name="story" value={s.key} checked={story === s.key} onChange={() => setStory(s.key)} data-step-first={i === 0 || undefined} required/>
            <span><b>{s.name.split(" ")[0]}</b><small>{s.programme}</small><span>{s.situation}</span></span></label>)}
        </fieldset>}
        {step === 1 && <div className="builder-fields" key="s1">
          <label className="field">Your name<input name="name" autoComplete="name" maxLength={80} required value={name} onChange={(e) => setName(e.target.value)} data-step-first/></label>
          <label className="field">Email<input type="email" name="email" autoComplete="email" maxLength={254} required value={email} onChange={(e) => setEmail(e.target.value)}/></label>
        </div>}
        {step === 2 && <div className="builder-fields" key="s2">
          <label className="field" htmlFor="signup-password">Password (12 characters or more)</label>
          <span className="field-wrap"><input id="signup-password" type={visible ? "text" : "password"} name="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} data-step-first aria-describedby="pw-strength"/>
            <button type="button" className="show" aria-pressed={visible} aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>{visible ? "Hide" : "Show"}</button></span>
          <span className="strength" data-level={level} aria-hidden="true"><i/></span>
          <small id="pw-strength" className="strength-text">{level < 0 ? "Use 12 characters or more; a short phrase works well." : strengthText[level]}</small>
        </div>}
        <div className="builder-nav">
          {step > 0 && <button type="button" className="ghost-button" onClick={() => go(step - 1)}>Back</button>}
          <button className="entry-button" disabled={!hydrated || busy}>{step < 2 ? `Next: ${stepNames[step + 1]}` : busy ? "Creating your account…" : "Create account"}</button>
        </div>
      </form>
    </div>
  </div>;
}
