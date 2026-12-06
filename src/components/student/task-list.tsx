"use client";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "../ui/icon";
import { useHydrated } from "../use-hydrated";

export type TaskItem = { id: string; title: string; dueDate: string | null; status: string; revision: number };
type Action = { type: "add"; task: TaskItem } | { type: "toggle"; id: string } | { type: "remove"; id: string };
type View = "todo" | "done";

const fmt = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const plus = (iso: string, days: number) => new Date(Date.parse(iso + "T12:00:00Z") + days * 86400000).toISOString().slice(0, 10);

async function call(path: string, method: string, body: unknown) {
  const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify(body) });
  if (!response.ok) throw new Error(response.status === 409 ? "That task changed elsewhere. Refreshing…" : "Couldn’t save that change. Try again.");
  return response.json();
}

/** Owner-scoped task list. Optimistic, then reconciled with a server refresh.
 *  `grouped` is the full Planner: views, quick date chips and grouped sections. */
export function TaskList({ tasks, today, grouped = false, compact = false, limit, suggestions = [] }: { tasks: TaskItem[]; today: string; grouped?: boolean; compact?: boolean; limit?: number; suggestions?: { title: string; dueDate: string | null; note: string }[] }) {
  const router = useRouter(), hydrated = useHydrated();
  const [title, setTitle] = useState(""), [due, setDue] = useState<string>(""), [error, setError] = useState(""), [view, setView] = useState<View>("todo"), [picking, setPicking] = useState(false);
  const [, start] = useTransition();
  const [list, apply] = useOptimistic(tasks, (state: TaskItem[], a: Action) =>
    a.type === "add" ? [a.task, ...state] : a.type === "remove" ? state.filter((t) => t.id !== a.id) : state.map((t) => t.id === a.id ? { ...t, status: t.status === "completed" ? "pending" : "completed" } : t));

  function run(action: Action, work: () => Promise<unknown>) {
    setError("");
    start(async () => { apply(action); try { await work(); } catch (e) { setError((e as Error).message); } router.refresh(); });
  }
  function create(name: string, dueDate: string | null) {
    const creationKey = crypto.randomUUID();
    run({ type: "add", task: { id: "tmp-" + creationKey, title: name, dueDate, status: "pending", revision: 1 } }, () => call("/api/tasks", "POST", { title: name, dueDate, creationKey }));
  }
  function add(e: React.FormEvent) {
    e.preventDefault(); const name = title.trim(); if (!name) return;
    create(name, due || null); setTitle(""); setDue(""); setPicking(false);
  }
  const toggle = (t: TaskItem) => run({ type: "toggle", id: t.id }, () => call(`/api/tasks/${t.id}`, "PATCH", { revision: t.revision, status: t.status === "completed" ? "pending" : "completed" }));
  const remove = (t: TaskItem) => run({ type: "remove", id: t.id }, () => call(`/api/tasks/${t.id}`, "DELETE", { revision: t.revision }));

  const pending = list.filter((t) => t.status !== "completed").sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const done = list.filter((t) => t.status === "completed");
  const weekEnd = plus(today, 6), tomorrow = plus(today, 1);
  const saturday = plus(today, (6 - new Date(today + "T12:00:00Z").getUTCDay() + 7) % 7 || 7);
  const overdue = pending.filter((t) => t.dueDate && t.dueDate < today);
  const sections = !grouped ? [{ label: "", items: pending.slice(0, limit ?? 50) }]
    : view === "todo" ? [
      { label: "Overdue", items: overdue }, { label: "Today", items: pending.filter((t) => t.dueDate === today) },
      { label: "Tomorrow", items: pending.filter((t) => t.dueDate === tomorrow) },
      { label: "This week", items: pending.filter((t) => t.dueDate && t.dueDate > tomorrow && t.dueDate <= weekEnd) },
      { label: "Later", items: pending.filter((t) => t.dueDate && t.dueDate > weekEnd) }, { label: "No date", items: pending.filter((t) => !t.dueDate) }]
    : [{ label: "", items: done.slice(0, 30) }];
  const visible = sections.filter((s) => s.items.length);
  const views: [View, string, number][] = [["todo", "To do", pending.length], ["done", "Done", done.length]];
  const label = (d: string) => d === today ? "Today" : d === tomorrow ? "Tomorrow" : fmt(d);
  const chips: [string, string][] = [["Today", today], ["Tomorrow", tomorrow], ["Weekend", saturday], ["Next week", plus(today, 7)]];
  const taken = new Set(list.map((t) => t.title.toLowerCase()));

  const row = (t: TaskItem) => {
    const late = t.dueDate && t.dueDate < today && t.status !== "completed";
    return <li key={t.id} className={"task-row" + (t.status === "completed" ? " done" : "") + (late ? " late" : "")}>
      <button className="check" aria-pressed={t.status === "completed"} aria-label={`${t.status === "completed" ? "Reopen" : "Complete"} ${t.title}`} disabled={!hydrated || t.id.startsWith("tmp-")} onClick={() => toggle(t)}><Icon name="check"/></button>
      <span className="task-title">{t.title}</span>
      {t.dueDate ? <span className={"task-due" + (late ? " overdue" : t.dueDate === today ? " today" : "")}><Icon name="calendar"/>{late ? "Overdue · " : ""}{label(t.dueDate)}</span> : <span className="task-due none">No date</span>}
      <button className="icon-button task-delete" aria-label={`Delete ${t.title}`} title="Delete task" disabled={!hydrated || t.id.startsWith("tmp-")} onClick={() => remove(t)}><Icon name="trash" width={15} height={15}/></button>
    </li>;
  };

  return <div className={"task-groups" + (grouped ? " task-full" : "")}>
    <form className="task-add" onSubmit={add}>
      <div className="task-add-row">
        <span className="task-add-icon" aria-hidden="true"><Icon name="plus"/></span>
        <label className="sr-only" htmlFor={`task-title-${compact ? "c" : "f"}`}>Task title</label>
        <input id={`task-title-${compact ? "c" : "f"}`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={grouped ? "What do you need to do? e.g. Revise unit 3 of DSA" : "Add a task"}/>
        <button className="primary-button" disabled={!hydrated || !title.trim()}>Add</button>
      </div>
      <div className="date-chips" role="group" aria-label="Due date">
        {chips.slice(0, compact ? 2 : 4).map(([name, d]) => <button key={name} type="button" className="chip" aria-pressed={due === d} onClick={() => { setDue(due === d ? "" : d); setPicking(false); }}>{name}</button>)}
        {!compact && (picking || (due && !chips.some(([, d]) => d === due))
          ? <><label className="sr-only" htmlFor="task-due-f">Due date</label><input id="task-due-f" type="date" value={due} min={today} onChange={(e) => setDue(e.target.value)}/></>
          : <button type="button" className="chip" onClick={() => setPicking(true)}><Icon name="calendar" width={14} height={14}/>Pick date</button>)}
        {due && <small className="date-chosen">Due {label(due)}</small>}
      </div>
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
    {grouped && <div className="task-views" role="tablist" aria-label="Task views">{views.map(([id, name, n]) => <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}>{name}<span className="tab-count">{n}</span></button>)}</div>}
    {visible.map((g) => <div className="task-group" key={g.label || "all"}>
      {g.label && <h3>{g.label}<span>{g.items.length}</span></h3>}
      <ul className="task-list">{g.items.map(row)}</ul>
    </div>)}
    {grouped && !visible.length && <div className="empty-state"><strong>{view === "done" ? "Nothing completed yet" : "You’re all clear"}</strong><p>{view === "done" ? "Tick a task to see it here." : "Add the next thing you need to do above."}</p></div>}
    {!grouped && !pending.length && <p className="empty-inline">Nothing pending. Add the next thing you need to do.</p>}
    {grouped && suggestions.filter((s) => !taken.has(s.title.toLowerCase())).length > 0 && <details className="task-suggest"><summary>Suggestions from your coursework <span className="tab-count">{suggestions.filter((s) => !taken.has(s.title.toLowerCase())).slice(0, 4).length}</span></summary><ul>{suggestions.filter((s) => !taken.has(s.title.toLowerCase())).slice(0, 4).map((s) => <li key={s.title}><div><strong>{s.title}</strong><small>{s.note}</small></div><button type="button" className="secondary-button" disabled={!hydrated} onClick={() => create(s.title, s.dueDate)}><Icon name="plus"/>Add</button></li>)}</ul></details>}
  </div>;
}
