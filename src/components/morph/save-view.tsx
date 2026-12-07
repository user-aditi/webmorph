"use client";
import { useState, useTransition } from "react";
import { Icon } from "../ui/icon";
import { saveViewAction } from "../../app/portal/student/morph/actions";

/** "Save view": keeps this composed view by name, so it opens the same way on any device (D1). */
export function SaveView({ query, slots, suggested }: { query: string; slots: string; suggested: string }) {
  const [open, setOpen] = useState(false), [name, setName] = useState(suggested);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (!open) return <div className="save-view">
    <button type="button" className="ghost-button" onClick={() => { setOpen(true); setSaid(null); }}><Icon name="plus" width={14} height={14}/>Save view</button>
    {said?.ok && <span className="save-view-said" role="status">{said.text}</span>}
  </div>;
  return <form className="save-view" onSubmit={(e) => {
    e.preventDefault();
    start(async () => {
      const result = await saveViewAction({ name, query, slots });
      if (result.ok) { setOpen(false); setSaid({ ok: true, text: `Saved as “${name.trim()}”. It’s on your dashboard on every device.` }); }
      else setSaid({ ok: false, text: result.reason });
    });
  }}>
    <label className="sr-only" htmlFor="save-view-name">Name this view</label>
    <input id="save-view-name" value={name} maxLength={40} required autoFocus onChange={(e) => setName(e.target.value)}/>
    <button className="primary-button" disabled={pending || !name.trim()}>{pending ? "Saving…" : "Save"}</button>
    <button type="button" className="ghost-button" onClick={() => setOpen(false)}>Cancel</button>
    {said && !said.ok && <span className="form-error" role="alert">{said.text}</span>}
  </form>;
}
