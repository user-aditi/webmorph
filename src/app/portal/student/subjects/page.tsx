import Link from "next/link";
import { subjectHref } from "../../../../morph/links";
import { requirePortalRole } from "../../../../services/portal-session";
import { listTeaching } from "../../../../domain/portal-work-queries";
import { readSnapshot } from "../../../../morph/server/snapshot";
import { attendancePercent } from "../../../../domain/percent";
export const metadata = { title: "Subjects" };
const short = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

// One card per subject (docs/34 phase 4): attendance ring, next exam, work to submit, and the way into the course.
export default async function Subjects() {
  const access = await requirePortalRole("student", "/portal/student/subjects");
  const [courses, snapshot] = await Promise.all([listTeaching(access.active), readSnapshot(access.active, access.user.id)]);
  const credits = courses.reduce((t, g) => t + g.course.credits, 0), due = snapshot.assignments.length;
  return <>
    <header className="page-heading"><div><h1>Subjects</h1><p>{courses.length} subjects · {credits} credits{due ? ` · ${due} to submit` : ""}</p></div>{snapshot.fees.term && <span className="heading-term">{snapshot.fees.term}</span>}</header>
    {courses.length ? <ul className="subject-cards stagger">{courses.map((g, i) => {
      const a = snapshot.attendance.find((x) => x.code === g.course.code), e = snapshot.exams.find((x) => x.code === g.course.code), w = snapshot.assignments.filter((x) => x.code === g.course.code);
      const tone = a?.percent == null ? "" : a.percent < 75 ? "risk" : a.percent < 80 ? "warn" : "good";
      return <li key={g.id} className="subject-card" style={{ "--i": i } as React.CSSProperties}>
        <div className="subject-card-head">
          <div><span className="course-code">{g.course.code}</span><h2><Link href={`/portal/student/courses/${g.id}`}>{g.course.title}</Link></h2><small>{g.faculty.user.name} · {g.course.credits} credits</small></div>
          {a?.percent == null ? <span className="ring subject-ring" role="img" aria-label="Attendance not recorded"><span>—</span></span>
            : <span className="ring subject-ring" data-tone={tone} style={{ "--p": Math.round(a.percent) } as React.CSSProperties} role="img" aria-label={`Attendance ${attendancePercent(a.percent)}`}><span>{attendancePercent(a.percent)}</span></span>}
        </div>
        <ul className="subject-facts">
          <li>{e ? <>Next exam <b>{e.days === 0 ? "today" : e.days === 1 ? "tomorrow" : `in ${e.days} days`}</b> · {short(e.date)}</> : <span className="muted">No exam scheduled</span>}</li>
          <li>{w.length ? <Link href={subjectHref(g.id, "assignments")} className={`tag ${w.some((x) => x.overdue) ? "tone-risk" : "tone-warn"}`}>{w.length} to submit</Link> : <span className="muted">Nothing to submit</span>}</li>
        </ul>
        <div className="subject-card-actions"><Link className="secondary-button" href={`/portal/student/courses/${g.id}`}>Open course<span className="sr-only"> {g.course.code}</span></Link><Link className="ghost-button" href={`/portal/student/pyqs/${g.course.code.toLowerCase()}`}>Practice paper<span className="sr-only"> for {g.course.code}</span></Link></div>
      </li>;
    })}</ul> : <div className="empty-state">No subjects are linked to your account.</div>}
    {courses.length > 0 && <nav className="page-links" aria-label="More for your subjects"><Link className="text-link" href="/portal/student/pyqs">All practice papers</Link><Link className="text-link" href="/academics/courses">Course catalogue</Link></nav>}
  </>;
}
