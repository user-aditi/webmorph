import Link from "next/link";
import { assignmentHref } from "../../../morph/links";
import { ViewTransition } from "react";
import { redirect } from "next/navigation";
import { requirePortalRole } from "../../../services/portal-session";
import { listTasks } from "../../../domain/tasks";
import { getDatabase } from "../../../services/database";
import { latestNotices, upcomingEvents, calendarCategoryLabels } from "../../../domain/university/public-queries";
import { studentOfferingScope } from "../../../domain/student-academics";
import { formatCharge } from "../../../contracts/portal-work";
import { TaskList } from "../../../components/student/task-list";
import { readSnapshot, signalsFrom } from "../../../morph/server/snapshot";
import { Icon } from "../../../components/ui/icon";
import { attendancePercent } from "../../../domain/percent";
import { pageFor } from "../../../morph/navigate";
import { readDismissed, readHistory, readLastTask } from "../../../morph/server/memory";
import { attentionFor, indiaClock, predict, predictContext } from "../../../morph/predict";
import { AttentionCard } from "../../../components/student/attention-card";
import { SavedViews } from "../../../components/student/saved-views";
import { HomeRearrange } from "../../../components/student/home-rearrange";
import { savedViewsAtStep } from "../../../morph/server/saved-at-step";
import { compose } from "../../../morph/compose";
import { detect } from "../../../morph/detect";
import { ago } from "../../../morph/learned";
import { ContinueTask, Suggestions } from "../../../components/student/continue-task";
import { academicNow } from "../../../services/clock";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

type Params = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const clock = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
const shortDate = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
type WidgetId = "attendance" | "exam" | "cgpa" | "fees" | "today" | "tasks" | "calendar" | "notices" | "requests";
const glanceWidgets: WidgetId[] = ["attendance", "exam", "cgpa", "fees"];

/** The hour and weekday in India, and how long ago the saved task was touched: read once per request. */
function clockNow(savedAt: number | null) {
  const now = new Date();
  return { ...indiaClock(academicNow(now)), savedAgo: savedAt ? ago(savedAt, now.getTime()) : null };
}

export default async function Home({ searchParams }: { searchParams: Params }) {
  const access = await requirePortalRole("student"), db = getDatabase();
  const params = await searchParams;
  const q = (one(params.q) ?? "").trim().slice(0, 300);
  // A bare page name ("subjects", "open my fees page") is plain navigation: no composition, no model call.
  const page = q ? pageFor(q) : null;
  if (page) redirect(page.href);
  // Requests are composed in the Morph workspace. Older Home links (?q=, ?v=, ?s=) are forwarded there.
  if (q) {
    const forward = new URLSearchParams({ q });
    for (const key of ["v", "s"]) { const value = one(params[key]); if (value) forward.set(key, value); }
    redirect(`/portal/student/morph?${forward}`);
  }
  const snapshot = await readSnapshot(access.active, access.user.id);

  const weekday = new Date(snapshot.today + "T12:00:00Z").getUTCDay();
  const [tasks, notices, slots, events, openRequests, history, lastTask, saved] = await Promise.all([
    listTasks(access.user.id), latestNotices(3),
    db.studentTimetableSlot.findMany({ where: { offering: studentOfferingScope(access.active), weekday }, include: { offering: { include: { course: true } } }, orderBy: { startMinute: "asc" } }),
    upcomingEvents(5),
    db.portalRequest.count({ where: { studentMembershipId: access.active.id, institutionId: access.active.institutionId, status: { in: ["submitted", "in_review", "needs_information"] } } }),
    readHistory(access.user.id), readLastTask(access.user.id), savedViewsAtStep(access.active, access.user.id),
  ]);
  const clockInfo = clockNow(lastTask?.when ?? null);
  const context = predictContext(snapshot);
  // The most pressing situation past a threshold leads Home, with the plan it opens (D2). Dismissed ones stay hidden.
  const pressingAll = attentionFor(context);
  const dismissed = await readDismissed(access.user.id, pressingAll.map((a) => a.key));
  const pressing = pressingAll.find((a) => !dismissed.has(a.key)) ?? null;
  const pressingSlots = pressing ? detect(pressing.q).slots : null;
  const pressingStages = pressingSlots ? compose(pressingSlots, signalsFrom(snapshot, pressingSlots.targetBasisPoints)).steps.map((s) => s.stage) : [];
  const suggested = predict(context, history, clockInfo, 5).filter((p) => p.intent !== pressing?.intent).slice(0, 4);
  const hour = Number(new Date().toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = access.user.name.split(" ")[0];
  const exam = snapshot.exams[0];
  const worst = [...snapshot.attendance].filter((a) => a.percent !== null).sort((a, b) => a.percent! - b.percent!)[0];

  // Up next: every dated item from records, soonest first.
  const upcoming = [
    ...snapshot.assignments.slice(0, 4).map((a) => ({ k: "a" + a.id, date: a.due, title: a.title, sub: `${a.code} · ${a.overdue ? "overdue" : "coursework"}`, href: assignmentHref(a.offeringId, a.id), risk: a.overdue })),
    ...snapshot.exams.slice(0, 3).map((e) => ({ k: "e" + e.code + e.date, date: e.date, title: `${e.code} ${e.title.toLowerCase()}`, sub: `Exam · in ${e.days} days`, href: "/portal/student/exams", risk: e.days <= 3 })),
    ...(snapshot.fees.balancePaise && snapshot.fees.nextDue ? [{ k: "fee", date: snapshot.fees.nextDue, title: `Fee balance ${formatCharge(snapshot.fees.balancePaise)}`, sub: snapshot.fees.overdue ? "Fees · overdue" : "Fees", href: "/portal/student/fees", risk: snapshot.fees.overdue }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);

  const attention = [worst && worst.percent! < 75, snapshot.assignments.some((a) => a.overdue), snapshot.fees.overdue, exam && exam.days <= 7].filter(Boolean).length;
  const day = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", { ...o, timeZone: "UTC" });
  const todayDate = new Date(snapshot.today + "T00:00:00Z");
  const daysTo = (d: Date) => Math.round((d.getTime() - todayDate.getTime()) / 86400000);

  // Widgets. Each keeps one view-transition name, so a request visibly moves it rather than redrawing the page.
  const glanceCard: Record<string, React.ReactNode> = {
    attendance: <Link href="/portal/student/attendance" className={worst && worst.percent! < 75 ? "risk" : undefined}><small>Lowest attendance</small><b>{attendancePercent(worst?.percent, 0)}</b><span>{worst ? worst.code : "No subjects"}{worst && worst.percent! < 75 ? " · below 75%" : ""}</span></Link>,
    exam: <Link href="/portal/student/exams" className={exam && exam.days <= 7 ? "risk" : undefined}><small>Next exam</small><b>{exam ? `${exam.days} days` : "—"}</b><span>{exam ? `${exam.code} · ${shortDate(exam.date)}` : "None scheduled"}</span></Link>,
    cgpa: <Link href="/portal/student/results"><small>CGPA</small><b>{snapshot.results.gpa?.toFixed(2) ?? "—"}</b><span>{snapshot.results.credits} credits</span></Link>,
    fees: <Link href="/portal/student/fees" className={snapshot.fees.overdue ? "risk" : undefined}><small>Fees due</small><b>{snapshot.fees.balancePaise ? formatCharge(snapshot.fees.balancePaise).replace(/\.00$/, "") : "Nil"}</b><span>{snapshot.fees.nextDue ? `By ${shortDate(snapshot.fees.nextDue)}` : "All paid"}</span></Link>,
  };
  const section: Record<string, React.ReactNode> = {
    today: <section className="surface home-today" aria-labelledby="today-title">
      <div className="surface-heading"><h2 id="today-title">Today</h2><Link className="text-link" href="/portal/student/timetable">Timetable</Link></div>
      <div className="home-today-grid">
        <div>
          <h3 className="mini-title">Classes</h3>
          {slots.length ? <ol className="timeline">{slots.map((s) => <li key={s.id}><time>{clock(s.startMinute)}</time><span className="node info"/><div><Link href={`/portal/student/courses/${s.offeringId}`}>{s.offering.course.code}</Link><small>{s.offering.course.title} · {s.room}</small></div></li>)}</ol>
            : <div className="home-empty"><Icon name="calendar"/><p>No classes today.</p></div>}
        </div>
        <div>
          <h3 className="mini-title">Up next</h3>
          {upcoming.length ? <ul className="upnext">{upcoming.map((u) => <li key={u.k} className={u.risk ? "risk" : undefined}><span className="upnext-date">{u.date < snapshot.today ? "Late" : u.date === snapshot.today ? "Today" : shortDate(u.date)}</span><div><Link href={u.href}>{u.title}</Link><small>{u.sub}</small></div></li>)}</ul>
            : <div className="home-empty"><Icon name="check"/><p>Nothing dated coming up.</p></div>}
        </div>
      </div>
    </section>,
    tasks: <section className="surface" aria-labelledby="tasks-title">
      <div className="surface-heading"><h2 id="tasks-title">Tasks</h2><Link className="text-link" href="/portal/student/planner">Planner</Link></div>
      <TaskList tasks={tasks} today={snapshot.today} compact limit={4}/>
    </section>,
    calendar: <section className="surface" aria-labelledby="cal-title">
      <div className="surface-heading"><h2 id="cal-title">Academic calendar</h2><Link className="text-link" href="/portal/student/campus#calendar">Full calendar</Link></div>
      {events.length ? <ul className="home-cal">{events.map((e) => { const n = daysTo(e.startsOn), on = e.startsOn <= todayDate && e.endsOn >= todayDate; return <li key={e.id} className={`cat-${e.category}`}>
        <span className="home-cal-date"><b>{day(e.startsOn, { day: "numeric" })}</b><span>{day(e.startsOn, { month: "short" })}</span></span>
        <div><span className="cal-cat">{calendarCategoryLabels[e.category] ?? e.category}</span><strong>{e.title}</strong><small>{on ? "Happening now" : n === 1 ? "Tomorrow" : `In ${n} days`}{e.endsOn.getTime() !== e.startsOn.getTime() ? ` · until ${day(e.endsOn, { day: "numeric", month: "short" })}` : ""}</small></div>
      </li>; })}</ul> : <p className="empty-inline">No upcoming dates.</p>}
    </section>,
    notices: <section className="surface home-notices" aria-labelledby="notices-title">
      <div className="surface-heading"><h2 id="notices-title">Notices</h2><Link className="text-link" href="/notices">All</Link></div>
      <ul>{notices.map((n) => <li key={n.slug}><time>{n.publishAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}</time><Link href={`/notices/${n.slug}`}>{n.title}</Link></li>)}</ul>
      {!notices.length && <p className="empty-inline">No current notices.</p>}
    </section>,
    requests: <Link className="request-cta" href="/portal/student/requests">
      <span className="request-cta-icon" aria-hidden="true"><Icon name="inbox"/></span>
      <span><b>Service requests</b><small>{openRequests ? `${openRequests} open · track progress` : "Bonafide, transcript or leave"}</small></span>
      <span className="request-cta-go" aria-hidden="true">→</span>
    </Link>,
  };
  const widget = (id: WidgetId, node: React.ReactNode) =>
    <ViewTransition key={id} name={"home-" + id}><div className="home-widget" data-widget={id}>{node}</div></ViewTransition>;

  return <div className="home">
    <header className="home-head">
      <div>
        <p className="home-date">{academicNow().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}</p>
        <ViewTransition name="home-title"><h1>{greeting}, {first}</h1></ViewTransition>
      </div>
      <div className="home-head-tools"><HomeRearrange/>
      <span className={"home-status" + (attention ? " warn" : "")}><span className="dot" aria-hidden="true"/>{attention ? `${attention} thing${attention === 1 ? "" : "s"} need${attention === 1 ? "s" : ""} your attention` : "You’re all caught up"}</span></div>
    </header>
    {pressing && <AttentionCard item={pressing} stages={pressingStages}/>}
    <div className="home-next">
      <ContinueTask owner={access.user.id} saved={lastTask} savedAgo={clockInfo.savedAgo}/>
      <Suggestions items={suggested}/>
      <SavedViews views={saved}/>
    </div>
    <nav className="glance" aria-label="At a glance">{glanceWidgets.map((id) => widget(id, glanceCard[id]))}</nav>
    <div className="home-row">{widget("today", section.today)}{widget("tasks", section.tasks)}</div>
    <div className="home-row">{widget("calendar", section.calendar)}<div className="home-side">{widget("notices", section.notices)}{widget("requests", section.requests)}</div></div>
  </div>;
}
