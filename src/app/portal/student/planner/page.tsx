import Link from "next/link";
import { requirePortalRole } from "../../../../services/portal-session";
import { listTasks } from "../../../../domain/tasks";
import { TaskList } from "../../../../components/student/task-list";
import { readSnapshot } from "../../../../morph/server/snapshot";
import { morphHref } from "../../../../morph/slots";
import { academicToday } from "../../../../services/clock";

const short = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
export const dynamic = "force-dynamic";
export const metadata = { title: "Planner" };
export default async function Planner() {
  const access = await requirePortalRole("student", "/portal/student/planner");
  const today = academicToday();
  const [tasks, snapshot] = await Promise.all([listTasks(access.user.id), readSnapshot(access.active, access.user.id)]);
  const pending = tasks.filter((t) => t.status === "pending");
  const weekEnd = new Date(Date.parse(today + "T12:00:00Z") + 6 * 86400000).toISOString().slice(0, 10);
  const thisWeek = tasks.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= weekEnd), weekDone = thisWeek.filter((t) => t.status === "completed").length;
  const pct = thisWeek.length ? Math.round(weekDone / thisWeek.length * 100) : 0;
  // One-click tasks drawn from real coursework and exams; nothing is created until the student presses Add.
  const suggestions = [
    ...snapshot.assignments.slice(0, 3).map((a) => ({ title: `Submit ${a.title} (${a.code})`, dueDate: a.due < today ? today : a.due, note: `${a.code} coursework · due ${short(a.due)}` })),
    ...snapshot.exams.slice(0, 2).map((e) => ({ title: `Revise for ${e.code} ${e.title.toLowerCase()}`, dueDate: null, note: `Exam in ${e.days} days` })),
  ];
  return <div className="planner-page">
    <header className="page-heading">
      <div><h1>Planner</h1><p>{pending.length} open{snapshot.tasks.overdue ? ` · ${snapshot.tasks.overdue} overdue` : ""}{thisWeek.length ? ` · ${weekDone}/${thisWeek.length} done this week` : ""}</p></div>
      <div className="actions">{thisWeek.length > 0 && <span className="mini-ring" style={{ ["--p" as string]: pct } as React.CSSProperties} title={`${pct}% of this week’s tasks done`}><span>{pct}%</span></span>}<Link className="secondary-button" href={morphHref("Plan my week")}>Plan my week</Link></div>
    </header>
    <section className="surface planner-main"><TaskList tasks={tasks} today={today} grouped suggestions={suggestions}/></section>
  </div>;
}
