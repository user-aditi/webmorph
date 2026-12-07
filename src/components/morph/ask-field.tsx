"use client";
import { useEffect, useState } from "react";
import { setComposing } from "../shell/logo";
import { calmMotion } from "../shell/display-settings";

/**
 * The empty workspace's own ask field (docs/34 phase 2). A plain GET form to the workspace, so it works before
 * scripts load; the placeholder rotates through example requests and the logo breathes once it is sent.
 */
export function AskField({ examples }: { examples: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (examples.length < 2 || calmMotion()) return;
    const t = setInterval(() => setI((n) => (n + 1) % examples.length), 3200);
    return () => clearInterval(t);
  }, [examples.length]);
  return <form className="ask-field" action="/portal/student" method="get" role="search" onSubmit={(e) => { if (!new FormData(e.currentTarget).get("q")?.toString().trim()) { e.preventDefault(); return; } setComposing(true); }}>
    <label className="sr-only" htmlFor="ask-field-q">What are you trying to do?</label>
    <input id="ask-field-q" name="q" autoComplete="off" maxLength={300} placeholder={`Try “${examples[i] ?? "plan my week"}”`}/>
    <button className="entry-button">Morph</button>
  </form>;
}
