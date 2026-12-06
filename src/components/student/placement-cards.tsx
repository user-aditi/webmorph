"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { applicationStatuses } from "../../contracts/student-work";
import { FileUpload } from "./file-upload";
import { Icon } from "../ui/icon";

export type Application = { id: string; company: string; role: string; status: string; appliedOn: string; notes: string; revision: number };
export type ResumeMeta = { id: string; filename: string; revision: number; size: number };
export type SkillProfile = { skills: string[]; revision: number };

const label = (s: string) => s[0].toUpperCase() + s.slice(1);
const day = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const initials = (n: string) => n.split(" ").map((w) => w[0]).slice(0, 2).join("");
export const statusTone: Record<string, string> = { planned: "", applied: "tone-info", interview: "tone-warn", offer: "tone-good", rejected: "tone-risk", withdrawn: "" };

/** Saves to the student's own placement records and refreshes the page. */
export function useStudentWork() {
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState(""), [message, setMessage] = useState("");
  const router = useRouter();
  async function save(data: unknown, tag = "save") {
    setBusy(tag); setError(""); setMessage("");
    try {
      const response = await fetch("/api/student-work", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!response.ok) throw new Error(response.status === 409 ? "This record changed. Reload and try again." : "Check your details and try again.");
      router.refresh(); return true;
    } catch (e) { setError((e as Error).message); return false; } finally { setBusy(null); }
  }
  return { busy, error, message, setMessage, save };
}

function Notices({ error, message }: { error: string; message: string }) {
  return <>{error && <p role="alert" className="form-error">{error}</p>}{message && <p role="status" className="form-notice">{message}</p>}</>;
}

/**
 * Resume and skills: what a company sees when the student applies. On Placements it sits beside the board;
 * as a Morph step ("upload my resume") it stands alone with the upload form already open.
 */
export function ResumeCard({ profile, resume, bare = false }: { profile: SkillProfile | null; resume: ResumeMeta | null; bare?: boolean }) {
  const { busy, error, message, setMessage, save } = useStudentWork();
  const [uploading, setUploading] = useState(bare || !resume), [editing, setEditing] = useState(false);
  const skills = profile?.skills ?? [];
  const done = Number(Boolean(resume)) + Number(skills.length > 0);
  const body = <>
    <div className="pc-file" data-state={resume ? "ok" : "missing"}>
      <span className="pc-file-icon" aria-hidden="true"><Icon name="document" width={20} height={20}/></span>
      <div>
        <b>{resume ? resume.filename : "No resume uploaded"}</b>
        <small>{resume ? `${Math.ceil(resume.size / 1024)} KB · version ${resume.revision} · private to you` : "Upload one before you apply to companies."}</small>
      </div>
      {resume && <a className="pc-mini" href={`/api/student-files/${resume.id}`}>View</a>}
    </div>
    {uploading
      ? <FileUpload kind="resume" recordKey="profile" current={resume} label={resume ? "Replace with a new file" : "Resume file"} hideCurrent/>
      : <button type="button" className="pc-action" onClick={() => setUploading(true)}><Icon name="send" width={15} height={15}/>Replace resume</button>}
    <div className="pc-skills">
      <div className="pc-row"><h3>Skills <span>{skills.length}</span></h3><button type="button" className="pc-mini" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? "Close" : skills.length ? "Edit" : "Add"}</button></div>
      {skills.length ? <ul className="job-skills">{skills.map((s) => <li key={s} className="have">{s}</li>)}</ul> : !editing && <p className="pc-empty">No skills listed yet. Companies match on these.</p>}
      {editing && <form className="workspace-form" onSubmit={async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget);
        const next = String(f.get("skills")).split(",").map((s) => s.trim()).filter(Boolean);
        if (await save({ action: "skills.save", revision: profile?.revision ?? 0, skills: next })) { setMessage("Skills saved."); setEditing(false); }
      }}><label>Skills, comma separated<input name="skills" maxLength={2000} defaultValue={skills.join(", ")} placeholder="JavaScript, SQL, communication"/></label><button className="primary-button" disabled={!!busy}>Save skills</button></form>}
    </div>
    <Notices error={error} message={message}/>
  </>;
  if (bare) return <div className="pc-card pc-bare">{body}</div>;
  return <section className="surface side-card pc-card" aria-labelledby="pc-resume">
    <header className="pc-head">
      <span className="pc-icon" aria-hidden="true"><Icon name="person" width={18} height={18}/></span>
      <div><h2 id="pc-resume">Resume & skills</h2><p>What companies see when you apply</p></div>
      <span className={`tag ${done === 2 ? "tone-good" : "tone-warn"}`}>{done === 2 ? "Ready" : `${done} of 2 done`}</span>
    </header>
    {body}
  </section>;
}

/** The student's application tracker: a status summary, each application with an inline update, and manual tracking. */
export function ApplicationsCard({ applications, today, bare = false }: { applications: Application[]; today: string; bare?: boolean }) {
  const { busy, error, message, setMessage, save } = useStudentWork();
  const [editing, setEditing] = useState<string | null>(null), [adding, setAdding] = useState(bare && !applications.length);
  const key = useRef<string | null>(null);
  const stages = ["applied", "interview", "offer"] as const;
  const count = (s: string) => applications.filter((a) => a.status === s).length;
  const body = <>
    <ol className="pc-pipeline" aria-label="Applications by stage">{stages.map((s) => <li key={s} data-on={count(s) > 0 || undefined}><b>{count(s)}</b><span>{label(s)}</span></li>)}</ol>
    {applications.length ? <ul className="pc-apps">{applications.map((a) => <li key={a.id}>
      <div className="pc-app">
        <span className="company-logo pc-logo" aria-hidden="true">{initials(a.company)}</span>
        <div><b>{a.company}</b><small>{a.role}</small><span className="pc-app-meta"><span className={`tag ${statusTone[a.status] ?? ""}`}>{label(a.status)}</span>{day(a.appliedOn)}</span></div>
        <button type="button" className="pc-mini" aria-expanded={editing === a.id} aria-label={`Update ${a.company}`} onClick={() => setEditing(editing === a.id ? null : a.id)}>{editing === a.id ? "Close" : "Update"}</button>
      </div>
      {editing === a.id && <form className="workspace-form pc-inline" onSubmit={async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget);
        if (await save({ action: "application.update", id: a.id, revision: a.revision, status: f.get("status"), notes: f.get("notes") })) { setMessage("Application updated."); setEditing(null); }
      }}><label>Status<select name="status" defaultValue={a.status}>{applicationStatuses.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label><label>Notes<textarea name="notes" defaultValue={a.notes} maxLength={1500} rows={2}/></label><button disabled={!!busy} className="primary-button">Save</button></form>}
    </li>)}</ul> : <p className="pc-empty">Nothing yet. Press Apply on a company, or track one you applied to elsewhere.</p>}
    {adding
      ? <form className="workspace-form pc-inline" onSubmit={async (e) => {
        e.preventDefault(); const form = e.currentTarget, f = new FormData(form); key.current ??= crypto.randomUUID();
        if (await save({ action: "application.create", creationKey: key.current, company: f.get("company"), role: f.get("role"), appliedOn: f.get("appliedOn"), status: f.get("status") })) { key.current = null; form.reset(); setAdding(false); setMessage("Application added."); }
      }}><label>Company<input name="company" maxLength={100} required/></label><label>Role<input name="role" maxLength={120} required/></label><label>Date<input name="appliedOn" type="date" defaultValue={today} required/></label><label>Status<select name="status" defaultValue="applied">{applicationStatuses.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>
        <div className="pc-form-actions"><button className="primary-button" disabled={!!busy}>Add</button><button type="button" className="ghost-button" onClick={() => setAdding(false)}>Cancel</button></div></form>
      : <button type="button" className="pc-add" onClick={() => setAdding(true)}><Icon name="plus" width={15} height={15}/>Track another company</button>}
    <Notices error={error} message={message}/>
  </>;
  if (bare) return <div className="pc-card pc-bare">{body}</div>;
  return <section className="surface side-card pc-card" aria-labelledby="pc-apps">
    <header className="pc-head">
      <span className="pc-icon" aria-hidden="true"><Icon name="briefcase" width={18} height={18}/></span>
      <div><h2 id="pc-apps">Applications</h2><p>{applications.length ? `${applications.length} tracked` : "None tracked yet"}</p></div>
    </header>
    {body}
  </section>;
}
