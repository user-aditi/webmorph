import Link from "next/link";
import { requirePortalRole } from "../../../../services/portal-session";
import { listTeaching } from "../../../../domain/portal-work-queries";
import { getCourse } from "../../../../domain/university/public-queries";
import { readSnapshot } from "../../../../morph/server/snapshot";
import { morphHref } from "../../../../morph/slots";
export const metadata = { title: "Practice papers" };
const short = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

// Paper stacks (docs/34 phase 4): one per subject, with its units and the exam it prepares for, soonest exam first.
export default async function Papers() {
  const access = await requirePortalRole("student", "/portal/student/pyqs");
  const [subjects, snapshot] = await Promise.all([listTeaching(access.active), readSnapshot(access.active, access.user.id)]);
  const courses = await Promise.all(subjects.map((s) => getCourse(s.course.code)));
  const rows = subjects.map((s, i) => ({ s, units: courses[i]?.units.length ?? 0, exam: snapshot.exams.find((e) => e.code === s.course.code) }))
    .sort((a, b) => (a.exam?.days ?? 1e9) - (b.exam?.days ?? 1e9));
  const next = rows[0]?.exam;
  return <>
    <header className="page-heading"><div><h1>Practice papers</h1><p>{next ? <>Next exam: <b>{next.code}</b> {next.days === 0 ? "today" : next.days === 1 ? "tomorrow" : `in ${next.days} days`}</> : "One paper per subject, from its current syllabus."}</p></div><div className="actions"><Link className="primary-button" href={morphHref("Prepare me for my next exam")}>Build a prep plan</Link></div></header>
    {rows.length ? <ul className="paper-stacks stagger">{rows.map(({ s, units, exam }, i) => <li key={s.id} style={{ "--i": i } as React.CSSProperties}>
      <Link className="paper-stack" href={`/portal/student/pyqs/${s.course.code.toLowerCase()}`}>
        <span className="course-code">{s.course.code}</span>
        <h2>{s.course.title}</h2>
        <small>{units ? `${units} units` : "Syllabus pending"} · 2025 paper</small>
        <span className={"paper-exam" + (exam && exam.days <= 7 ? " is-soon" : "")}>{exam ? `Exam ${short(exam.date)} · ${exam.days === 0 ? "today" : `in ${exam.days} days`}` : "No exam scheduled"}</span>
      </Link>
    </li>)}</ul> : <p className="empty-state">No subject papers are available.</p>}
    <p className="reference-note">Project-authored demonstration papers, not archives of a real university’s examinations. <Link className="text-link" href="/portal/student/exams">Exam dates</Link></p>
  </>;
}
