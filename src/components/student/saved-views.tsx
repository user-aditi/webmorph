"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Icon } from "../ui/icon";
import { deleteViewAction, renameViewAction } from "../../app/portal/student/morph/actions";

type View = { id: string; name: string; query: string; href: string | null };

/** The student's saved views (D1): open, rename or delete. Stored with the account, so every device shows them. */
export function SavedViews({ views }: { views: View[] }) {
  const [editing, setEditing] = useState<string | null>(null), [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!views.length) return null;
  const run = (job: () => Promise<{ ok: boolean; reason?: string }>) => start(async () => { const r = await job(); setError(r.ok ? null : r.reason ?? "That didn’t work."); if (r.ok) setEditing(null); });
  return <section className="saved-views" aria-labelledby="saved-views-title">
    <p className="eyebrow" id="saved-views-title">Your saved views</p>
    <ul>{views.map((v) => <li key={v.id}>
      {editing === v.id
        ? <form onSubmit={(e) => { e.preventDefault(); run(() => renameViewAction({ id: v.id, name: draft })); }}>
          <label className="sr-only" htmlFor={"rename-" + v.id}>New name for {v.name}</label>
          <input id={"rename-" + v.id} value={draft} maxLength={40} required autoFocus onChange={(e) => setDraft(e.target.value)}/>
          <button className="primary-button" disabled={pending}>Rename</button>
          <button type="button" className="ghost-button" onClick={() => setEditing(null)}>Cancel</button>
        </form>
        : <>
          {v.href ? <Link className="saved-view-open" href={v.href}><Icon name="spark" width={14} height={14}/><b>{v.name}</b><small>“{v.query}”</small></Link>
            : <span className="saved-view-open"><b>{v.name}</b><small>No longer matches the portal. <Link href={`/portal/student/morph?q=${encodeURIComponent(v.query)}`}>Ask again</Link></small></span>}
          <button type="button" className="text-link saved-view-rename" aria-label={`Rename ${v.name}`} onClick={() => { setEditing(v.id); setDraft(v.name); setError(null); }}>Rename</button>
          <button type="button" className="icon-button" aria-label={`Delete ${v.name}`} disabled={pending} onClick={() => run(() => deleteViewAction({ id: v.id }))}><Icon name="trash" width={14} height={14}/></button>
        </>}
    </li>)}</ul>
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
