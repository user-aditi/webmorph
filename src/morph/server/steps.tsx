import Link from "next/link";
import { assignmentHref, subjectHref } from "../links";
import { Icon } from "../../components/ui/icon";
import { getDatabase } from "../../services/database";
import type { WorkMember } from "../../domain/portal-work-queries";
import { readStudentAttendance, readStudentEligibility, readStudentResults, studentOfferingScope } from "../../domain/student-academics";
import { dateInZone, shiftDate } from "../../domain/calendar";
import { getCurrentTerm } from "../../domain/portal-queries";
import { latestNotices } from "../../domain/university/public-queries";
import { feeState } from "../../contracts/student-work";
import { formatCharge } from "../../contracts/portal-work";
import { careerData } from "../../domain/student-work";
import { listTasks } from "../../domain/tasks";
import { AcademicAttendance } from "../../components/student/academic-attendance";
import { AcademicResults } from "../../components/student/academic-results";
import { EligibilityTable } from "../../components/student/eligibility-table";
import { CareerWorkspace } from "../../components/student/career-workspace";
import { ApplicationsCard, ResumeCard } from "../../components/student/placement-cards";
import { TaskList } from "../../components/student/task-list";
import type { Slots, StepId } from "../catalog";
import { answer as answerQuestion } from "../knowledge/search";
import { knowledgeDocs, knownTopics } from "../knowledge";
import { requestPolicies } from "../../domain/portal-work-queries";
import { requestKinds, requestLabels, requestStatusLabels, type RequestStatus } from "../../contracts/portal-work";
import { WorkActionForm } from "../../components/portal/work-action-form";
import type { Snapshot } from "./snapshot";
import { attendancePercent } from "../../domain/percent";

type Ctx = { id: StepId; slots: Slots; member: WorkMember; ownerId: string; snapshot: Snapshot; query?: string };
const TZ = "Asia/Kolkata";
const when = (d: Date) => d.toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });
const shortDate = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const clock = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

function window(slots: Slots, today: string) {
  const from = slots.horizon === "tomorrow" ? shiftDate(today, 1) : today;
  const to = slots.horizon === "today" || slots.horizon === "tomorrow" ? from : slots.horizon === "week" ? shiftDate(today, 6) : slots.horizon === "month" ? shiftDate(today, 30) : null;
  return { from, to, within: (d: string, overdue = false) => (!to || d <= to) && (overdue || d >= from) };
}
const toneFor = (percent: number | null, target: number) => percent === null ? "info" : percent < target ? "risk" : percent < target + 5 ? "warn" : "good";

export async function StepBody(ctx: Ctx) {
  try { return await render(ctx); }
  catch { return <p className="form-error" role="status">This part of the workspace couldn’t load. Your records are unchanged — open the full page instead.</p>; }
}

async function render({ id, slots, member, ownerId, snapshot, query = "" }: Ctx) {
  const db = getDatabase(), scope = studentOfferingScope(member), today = snapshot.today, range = window(slots, today);
  const offering = { ...scope, ...(slots.subject ? { course: { code: slots.subject } } : {}) };
  const target = slots.targetBasisPoints / 100;
  const subjectOk = (code: string) => !slots.subject || slots.subject === code;

  switch (id) {
    case "answer": {
      const result = answerQuestion(query, await knowledgeDocs(), today);
      if (!result.found) {
        const topics = await knownTopics();
        return <div className="answer-card answer-none">
          <p className="answer-lead">I don’t have anything about “{result.topic}” in the university’s published policies, calendar, notices or offices.</p>
          {result.nearby.length > 0 && <><p className="muted">Possibly related:</p><ul className="answer-links">{result.nearby.map((h) => <li key={h.doc.id}><Link href={h.doc.href}>{h.doc.title}{h.doc.heading ? ` · ${h.doc.heading}` : ""}</Link></li>)}</ul></>}
          <p className="muted">Things I can answer:</p>
          <ul className="answer-links">{topics.slice(0, 14).map((t) => <li key={t.href}><Link href={t.href}>{t.title}</Link></li>)}<li><Link href="/calendar">Academic calendar and holidays</Link></li><li><Link href="/contact">Offices and contacts</Link></li></ul>
        </div>;
      }
      if (result.kind === "calendar") {
        const [first, ...later] = result.hits, d = first.doc;
        const daysTo = d.date ? Math.round((Date.parse(d.date) - Date.parse(today)) / 86400000) : null;
        return <div className="answer-card ans">
          <p className="ans-source"><Icon name="calendar" width={14} height={14}/>Academic calendar</p>
          <div className="ans-event">
            {d.date && <span className="ans-date"><b>{new Date(d.date + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", timeZone: "UTC" })}</b><span>{new Date(d.date + "T12:00:00Z").toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}</span></span>}
            <div><h3>{d.title}</h3><p>{d.date ? shortDate(d.date) : ""}{d.endDate && d.endDate !== d.date ? ` – ${shortDate(d.endDate)}` : ""}{daysTo !== null && <> · <strong>{daysTo <= 0 ? "happening now" : daysTo === 1 ? "tomorrow" : `in ${daysTo} days`}</strong></>}</p>{first.best[0] && <small>{first.best[0]}</small>}</div>
          </div>
          {later.length > 0 && <><p className="ans-label">After that</p><ul className="ans-list">{later.map((h) => <li key={h.doc.id}><time>{h.doc.date ? shortDate(h.doc.date) : ""}</time><span>{h.doc.title}</span></li>)}</ul></>}
          <footer className="ans-foot"><Link className="secondary-button" href="/portal/student/campus#calendar">Open the calendar</Link><span>Source: published academic calendar</span></footer>
        </div>;
      }
      const [top, ...rest] = result.hits;
      const kindIcon = { policy: "shield", calendar: "calendar", notice: "bell", office: "person", facility: "building", page: "info" } as const;
      const cta = { policy: "Read the full policy", calendar: "Open the calendar", notice: "Read the notice", office: "See the office directory", facility: "See facilities", page: "Open this page" }[top.doc.kind];
      return <div className="answer-card ans">
        <p className="ans-source"><Icon name={kindIcon[top.doc.kind]} width={14} height={14}/>{top.doc.source}</p>
        <h3 className="ans-heading">{top.doc.heading ?? top.doc.title}</h3>
        {top.doc.heading && <p className="ans-parent">{top.doc.title}</p>}
        <blockquote className="ans-quote">{top.best.map((p, i) => <p key={i}>{p}</p>)}</blockquote>
        <footer className="ans-foot"><Link className="primary-button" href={top.doc.href}>{cta}</Link><span>Quoted from the published text. Read it in full before acting on it.</span></footer>
        {rest.length > 0 && <div className="ans-related"><p className="ans-label">Also relevant</p><ul>{rest.map((h) => <li key={h.doc.id}><Link href={h.doc.href}><Icon name={kindIcon[h.doc.kind]} width={14} height={14}/><span><b>{h.doc.heading ?? h.doc.title}</b>{h.doc.heading && <small>{h.doc.title}</small>}</span></Link></li>)}</ul></div>}
      </div>;
    }
    case "request_status": {
      const q = query.toLowerCase();
      const kind = /bonafide|certificate/.test(q) ? "bonafide" : /transcript/.test(q) ? "transcript" : /leave/.test(q) ? "leave" : null;
      const rows = await db.portalRequest.findMany({ where: { studentMembershipId: member.id, institutionId: member.institutionId, ...(kind ? { kind } : {}) }, orderBy: { createdAt: "desc" }, take: 6 });
      const name = kind ? requestLabels[kind].replace(/ request$/, "").toLowerCase() : "service";
      if (rows.length) return <ul className="productive-list">{rows.map((r) => <li key={r.id}><div><Link href="/portal/student/requests">{r.subject}</Link><small>{requestLabels[r.kind as typeof requestKinds[number]] ?? r.kind} · sent {r.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: TZ })}</small></div><span className={`tag ${r.status === "resolved" ? "tone-good" : r.status === "rejected" ? "tone-risk" : r.status === "needs_information" ? "tone-warn" : "tone-info"}`}>{requestStatusLabels[r.status as RequestStatus] ?? r.status}</span></li>)}</ul>;
      const procedures = (await requestPolicies(member)).filter((p) => !kind || p.kind === kind);
      return <div className="answer-card">
        <p className="answer-lead">I can’t see any {name} request from you yet.{kind ? " You can apply now:" : " You can start one here:"}</p>
        {procedures.map(({ kind: k, procedure }) => <details key={k} className="request-kind" open={procedures.length === 1}><summary>{requestLabels[k]}</summary>{procedure ? <><p><Link className="text-link" href={`/policies/${procedure.policy.slug}`}>{procedure.policy.title}</Link></p><WorkActionForm action="request.create" record={{ kind: k, policyRevisionId: procedure.id }} label="Apply now"><label>Subject<input name="subject" maxLength={160} required defaultValue={requestLabels[k]}/></label><label>Request details<textarea name="details" minLength={10} maxLength={3000} rows={3} required placeholder="Purpose, e.g. scholarship application or bank account"/></label></WorkActionForm></> : <p>The procedure is unavailable. Contact the office before applying.</p>}</details>)}
      </div>;
    }
    case "standing": {
      const rows = snapshot.attendance.filter((a) => subjectOk(a.code));
      if (!rows.length) return <p className="empty-inline">No enrolled subjects with recorded classes.</p>;
      return <div>{rows.map((a) => {
        const tone = toneFor(a.percent, target), color = `var(--${tone})`;
        return <div className="subject-meter" key={a.code}>
          <div className="ring" style={{ "--p": Math.round(a.percent ?? 0), "--c": color } as React.CSSProperties}><span>{attendancePercent(a.percent, 0)}</span></div>
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <span><strong>{a.code}</strong> · {a.title}</span>
              <span className={`tag tone-${tone}`}>{a.percent === null ? "Records incomplete" : a.percent < target ? `Below ${target}%` : a.percent < target + 5 ? "On the edge" : "Safe"}</span>
            </div>
            <div className="bar" style={{ "--c": color } as React.CSSProperties}><i style={{ width: `${Math.min(100, a.percent ?? 0)}%` }}/><b style={{ left: `${target}%` }}/></div>
            <small>{a.attended} of {a.held} counted classes attended · {a.future} scheduled ahead</small>
          </div>
        </div>;
      })}</div>;
    }
    case "recovery": {
      const subjects = (await readStudentAttendance(member)).filter((s) => subjectOk(s.courseCode));
      const lowest = [...subjects].filter((s) => s.currentPercent !== null).sort((a, b) => a.currentPercent! - b.currentPercent!)[0];
      return <AcademicAttendance key={`${slots.subject}-${slots.targetBasisPoints}-${slots.skipTomorrow}`} subjects={subjects}
        initialSubject={slots.subject ?? lowest?.courseCode} initialTargetBasisPoints={slots.targetBasisPoints} hideSummary hideUpcoming
        missTomorrowOn={slots.skipTomorrow ? shiftDate(today, 1) : null}/>;
    }
    case "next_classes":
    case "today_classes": {
      const subjects = (await readStudentAttendance(member)).filter((s) => subjectOk(s.courseCode));
      // "Today's classes" follows a tomorrow horizon ("my timetable for tomorrow").
      const dayOf = slots.horizon === "tomorrow" ? shiftDate(today, 1) : today;
      const day = id === "today_classes" ? { from: dayOf, to: dayOf } : range;
      const classes = subjects.flatMap((s) => s.upcoming.map((c) => ({ ...c, code: s.courseCode, title: s.courseTitle, offeringId: s.offeringId })))
        .filter((c) => { const d = dateInZone(c.startsAt, TZ); return d >= day.from && (!day.to || d <= day.to); })
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 8);
      if (!classes.length && id === "today_classes") {
        const weekday = new Date(dayOf + "T12:00:00Z").getUTCDay();
        const slotsToday = await db.studentTimetableSlot.findMany({ where: { offering, weekday }, include: { offering: { include: { course: true } } }, orderBy: { startMinute: "asc" } });
        if (slotsToday.length) return <ol className="timeline">{slotsToday.map((s) => <li key={s.id}><time>{clock(s.startMinute)}</time><span className="node info"/><div><Link href={`/portal/student/courses/${s.offeringId}`}>{s.offering.course.code} · {s.offering.course.title}</Link><small>{s.room} · until {clock(s.startMinute + s.durationMinute)}</small></div></li>)}</ol>;
      }
      if (!classes.length && (id === "today_classes" || slots.horizon === "today" || slots.horizon === "tomorrow")) {
        const later = subjects.flatMap((s) => s.upcoming.map((c) => ({ ...c, code: s.courseCode, title: s.courseTitle, offeringId: s.offeringId }))).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 5);
        if (later.length) return <div style={{ display: "grid", gap: 10 }}><p className="notice">Nothing scheduled {slots.horizon === "tomorrow" ? "tomorrow" : id === "today_classes" || slots.horizon === "today" ? "today" : "in this window"}. Your next classes:</p><ol className="timeline">{later.map((c) => <li key={c.id}><time>{new Date(c.startsAt).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", timeZone: TZ })}</time><span className="node info"/><div><Link href={`/portal/student/courses/${c.offeringId}`}>{c.code} · {c.title}</Link><small>{when(new Date(c.startsAt))} · {c.room}</small></div></li>)}</ol></div>;
      }
      if (!classes.length) {
        return <p className="empty-inline">No scheduled classes in this window{slots.subject ? ` for ${slots.subject}` : ""}.</p>;
      }
      return <ol className="timeline">{classes.map((c) => {
        const a = snapshot.attendance.find((x) => x.code === c.code); const tone = toneFor(a?.percent ?? null, target);
        return <li key={c.id}><time>{new Date(c.startsAt).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", timeZone: TZ })}</time><span className={`node ${tone === "risk" ? "risk" : tone === "warn" ? "warn" : "info"}`}/><div><Link href={`/portal/student/courses/${c.offeringId}`}>{c.code} · {c.title}</Link><small>{when(new Date(c.startsAt))} · {c.room}{tone === "risk" ? " · attendance at risk — don’t miss" : ""}</small></div></li>;
      })}</ol>;
    }
    case "exam_countdown": {
      const exams = snapshot.exams.filter((e) => subjectOk(e.code) && range.within(e.date));
      if (!exams.length) return <p className="empty-inline">No exams in this window{slots.subject ? ` for ${slots.subject}` : ""}.</p>;
      return <><div className="countdown">{exams.slice(0, 6).map((e) => <Link key={e.code + e.date} href={`/portal/student/pyqs/${e.code.toLowerCase()}`}>
        <span className="course-code">{e.code}</span>
        <span className="days">{e.days}<small>{e.days === 1 ? "day" : "days"}</small></span>
        <strong style={{ fontSize: ".9rem" }}>{e.title}</strong>
        <small>{shortDate(e.date)} · practice papers →</small>
      </Link>)}</div><p className="table-actions"><a href="/api/student-calendar" download>Add exams and deadlines to your calendar (.ics)</a></p></>;
    }
    case "study_material": {
      const subjects = await db.portalOffering.findMany({ where: offering, include: { course: true }, orderBy: { course: { code: "asc" } }, take: 20 });
      const examSoon = new Set(snapshot.exams.filter((e) => e.days <= 14).map((e) => e.code));
      return <ul className="productive-list">{subjects.sort((a, b) => Number(examSoon.has(b.course.code)) - Number(examSoon.has(a.course.code))).map((s) => <li key={s.id}>
        <div><strong>{s.course.code} · {s.course.title}</strong><div className="table-actions"><Link href={subjectHref(s.id, "syllabus")}>Syllabus</Link><Link href={subjectHref(s.id, "books")}>Books</Link><Link href={`/portal/student/pyqs/${s.course.code.toLowerCase()}`}>Practice papers</Link></div></div>
        {examSoon.has(s.course.code) && <span className="tag tone-warn">Exam soon</span>}
      </li>)}{!subjects.length && <li className="empty-inline">No enrolled subject material.</li>}</ul>;
    }
    case "assignments": {
      const work = snapshot.assignments.filter((a) => subjectOk(a.code) && range.within(a.due, true));
      if (!work.length) return <p className="empty-inline">Nothing waiting for submission{slots.subject ? ` in ${slots.subject}` : ""}.</p>;
      return <ul className="productive-list">{work.slice(0, 8).map((a) => <li key={a.id}>
        <div><Link href={assignmentHref(a.offeringId, a.id)}>{a.title}</Link><small>{a.code} · due {shortDate(a.due)}</small></div>
        <span className={`tag ${a.overdue ? "tone-risk" : a.due <= shiftDate(today, 3) ? "tone-warn" : ""}`}>{a.overdue ? "Overdue" : a.due <= shiftDate(today, 3) ? "Due soon" : "Not submitted"}</span>
      </li>)}</ul>;
    }
    case "tasks": {
      const tasks = await listTasks(ownerId);
      return <TaskList tasks={tasks.map((t) => ({ ...t, dueDate: t.dueDate }))} today={today} compact limit={slots.density === "compact" ? 5 : 8}/>;
    }
    case "gpa": {
      const r = await readStudentResults(member);
      return <div className="stat-row">
        <div className="stat"><span className="stat-label">Recorded CGPA</span><span className="stat-value">{r.gpa?.toFixed(2) ?? "—"}<small>/ 10</small></span></div>
        <div className="stat"><span className="stat-label">Released credits</span><span className="stat-value">{r.credits}</span></div>
        <div className="stat"><span className="stat-label">Backlogs</span><span className="stat-value">{r.backlogs ?? "?"}</span></div>
        <div className="stat"><span className="stat-label">Terms recorded</span><span className="stat-value">{r.terms.length}</span></div>
      </div>;
    }
    case "semester_results": {
      // Released semester results, plus each current subject's internal marks (mid-semester, quizzes) one click away.
      const current = snapshot.attendance.filter((a) => subjectOk(a.code));
      return <>
        {current.length > 0 && <p className="table-actions" aria-label="Internal marks this term">Internal marks: {current.map((a) => <Link key={a.offeringId} href={subjectHref(a.offeringId, "marks")}>{a.code}</Link>)}</p>}
        <AcademicResults results={await readStudentResults(member)} hideSummary/>
      </>;
    }
    case "eligibility": return <EligibilityTable companies={(await readStudentEligibility(member)).companies}/>;
    case "skill_gap": {
      const [{ companies }, data] = await Promise.all([readStudentEligibility(member), careerData(member.id)]);
      const have = new Set((data.profile?.skills ?? []).map((s) => s.toLowerCase()));
      const demand = new Map<string, string[]>();
      for (const c of companies) for (const skill of c.skills.split(",").map((s) => s.trim())) if (!have.has(skill.toLowerCase())) demand.set(skill, [...(demand.get(skill) ?? []), c.name]);
      const gaps = [...demand.entries()].sort((a, b) => b[1].length - a[1].length);
      return <div style={{ display: "grid", gap: 12 }}>
        {gaps.length ? <ul className="productive-list">{gaps.slice(0, 7).map(([skill, by]) => <li key={skill}><div><strong>{skill}</strong><small>Asked for by {by.join(", ")}</small></div><span className="tag">{by.length} {by.length === 1 ? "company" : "companies"}</span></li>)}</ul>
          : <p className="empty-inline">Your listed skills cover every skill the example companies ask for.</p>}
        <small>Compares exact skill labels on your profile with the authored company list — not a proficiency assessment. Have: {have.size ? [...have].join(", ") : "no skills listed yet"}.</small>
      </div>;
    }
    case "career": {
      const [data, eligibility] = await Promise.all([careerData(member.id), readStudentEligibility(member)]);
      return <CareerWorkspace companies={eligibility.companies} profile={data.profile ? { skills: data.profile.skills, revision: data.profile.revision } : null}
        resume={data.resume ? { id: data.resume.id, filename: data.resume.filename, size: data.resume.size, revision: data.resume.revision } : null}
        applications={data.applications.map((a) => ({ id: a.id, company: a.company, role: a.role, status: a.status, appliedOn: a.appliedOn, notes: a.notes, revision: a.revision }))} today={today}/>;
    }
    case "resume": {
      const data = await careerData(member.id);
      return <ResumeCard bare profile={data.profile ? { skills: data.profile.skills, revision: data.profile.revision } : null}
        resume={data.resume ? { id: data.resume.id, filename: data.resume.filename, size: data.resume.size, revision: data.resume.revision } : null}/>;
    }
    case "applications": {
      const data = await careerData(member.id);
      return <ApplicationsCard bare today={today} applications={data.applications.map((a) => ({ id: a.id, company: a.company, role: a.role, status: a.status, appliedOn: a.appliedOn, notes: a.notes, revision: a.revision }))}/>;
    }
    case "fee_summary": {
      const f = snapshot.fees;
      return <div className="stat-row">
        <div className="stat"><span className="stat-label">Outstanding</span><span className="stat-value" style={{ color: f.balancePaise ? (f.overdue ? "var(--risk)" : "var(--ink)") : "var(--good)" }}>{formatCharge(f.balancePaise)}</span></div>
        <div className="stat"><span className="stat-label">Earliest due</span><span className="stat-value" style={{ fontSize: "1.6rem" }}>{f.nextDue ? shortDate(f.nextDue) : "—"}</span></div>
        <div className="stat"><span className="stat-label">Term</span><span className="stat-value" style={{ fontSize: "1.2rem" }}>{f.term ?? "—"}</span></div>
      </div>;
    }
    case "fee_ledger": {
      const term = await getCurrentTerm(member.institutionId);
      const rows = await db.studentFeeLine.findMany({ where: { studentMembershipId: member.id, termId: term?.id ?? "no-current-term" }, orderBy: { dueOn: "asc" } });
      return <><div className="data-table-wrap" role="region" aria-label="Current fee ledger" tabIndex={0}><table className="plain-table"><thead><tr><th>Fee head</th><th className="num">Amount</th><th className="num">Paid</th><th className="num">Balance</th><th>Status</th><th>Due</th></tr></thead>
        <tbody>{rows.map((r) => { const st = feeState(r.amountPaise, r.paidPaise); return <tr key={r.id}><td>{r.head}</td><td className="num">{formatCharge(r.amountPaise)}</td><td className="num">{formatCharge(r.paidPaise)}</td><td className="num">{formatCharge(st.balance)}</td><td><span className={`tag ${st.status === "Paid" ? "tone-good" : r.dueOn < today ? "tone-risk" : "tone-warn"}`}>{st.status}</span></td><td>{shortDate(r.dueOn)}</td></tr>; })}
          {!rows.length && <tr><td colSpan={6}>No fee lines for the current term.</td></tr>}</tbody></table></div>
        <p className="table-actions"><Link href="/portal/student/fees">Full ledger and printable statement</Link></p></>;
    }
    case "timeline": {
      const tasks = (await listTasks(ownerId)).filter((t) => t.status === "pending" && t.dueDate && range.within(t.dueDate, true));
      const items = [
        ...snapshot.exams.filter((e) => range.within(e.date)).map((e) => ({ k: "e" + e.code + e.date, date: e.date, title: `${e.code} exam`, sub: e.title, href: "/portal/student/exams", tone: e.days <= 3 ? "risk" : "warn" })),
        ...snapshot.assignments.filter((a) => range.within(a.due, true)).map((a) => ({ k: "a" + a.id, date: a.due, title: a.title, sub: `${a.code} · assignment`, href: assignmentHref(a.offeringId, a.id), tone: a.overdue ? "risk" : "warn" })),
        ...tasks.map((t) => ({ k: "t" + t.id, date: t.dueDate!, title: t.title, sub: "Your task", href: "/portal/student/planner", tone: t.dueDate! < today ? "risk" : "info" })),
        ...(snapshot.fees.balancePaise && snapshot.fees.nextDue && range.within(snapshot.fees.nextDue, true) ? [{ k: "fee", date: snapshot.fees.nextDue, title: `Fee balance ${formatCharge(snapshot.fees.balancePaise)}`, sub: "Fees", href: "/portal/student/fees", tone: snapshot.fees.overdue ? "risk" : "info" }] : []),
      ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10);
      if (!items.length) return <p className="empty-inline">No dated deadlines in this window. Undated tasks stay in your planner.</p>;
      return <><ol className="timeline">{items.map((i) => <li key={i.k}><time>{i.date < today ? "Late" : i.date === today ? "Today" : shortDate(i.date)}</time><span className={`node ${i.tone}`}/><div><Link href={i.href}>{i.title}</Link><small>{i.sub}</small></div></li>)}</ol><p className="table-actions"><a href="/api/student-calendar" download>Add exams and deadlines to your calendar (.ics)</a></p></>;
    }
    case "notices": {
      const notices = await latestNotices(5);
      return <ul className="productive-list">{notices.map((n) => <li key={n.slug}><div><Link href={`/notices/${n.slug}`}>{n.title}</Link><small>{n.publishAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: TZ })}</small></div></li>)}{!notices.length && <li className="empty-inline">No current notices.</li>}</ul>;
    }
    case "subject_overview": {
      const subjects = await db.portalOffering.findMany({ where: offering, include: { course: true, faculty: { include: { user: { select: { name: true } } } } }, take: 4 });
      return <div className="card-grid">{subjects.map((s) => {
        const a = snapshot.attendance.find((x) => x.code === s.course.code), e = snapshot.exams.find((x) => x.code === s.course.code), w = snapshot.assignments.filter((x) => x.code === s.course.code);
        return <Link key={s.id} className="course-card" href={`/portal/student/courses/${s.id}`}>
          <div className="course-card-top"><span className="course-code">{s.course.code}</span><span className="tag">{s.course.credits} credits</span></div>
          <h3>{s.course.title}</h3>
          <small>{s.faculty.user.name}</small>
          <div className="facts"><div><dt>Attendance</dt><dd>{attendancePercent(a?.percent)}</dd></div><div><dt>Next exam</dt><dd>{e ? `${e.days} days` : "None"}</dd></div><div><dt>Pending work</dt><dd>{w.length}</dd></div></div>
        </Link>;
      })}{!subjects.length && <p className="empty-inline">No matching enrolled subject.</p>}</div>;
    }
  }
}
