import Link from "next/link";
import { requirePortalRole } from "../../../../services/portal-session";
import { readStudentAttendance } from "../../../../domain/student-academics";
import { AcademicAttendance } from "../../../../components/student/academic-attendance";
import { Tabs } from "../../../../components/ui/tabs";
import { attendancePercent } from "../../../../domain/percent";

export const metadata = { title: "Attendance" };
export default async function Attendance() {
  const { active } = await requirePortalRole("student", "/portal/student/attendance");
  const subjects = await readStudentAttendance(active);
  const counted = subjects.filter((s) => s.currentPercent !== null);
  const attended = counted.reduce((a, s) => a + s.attended, 0), held = counted.reduce((a, s) => a + s.held, 0);
  const overall = held ? attended / held * 100 : null;
  const below = counted.filter((s) => s.currentPercent! < 75).length;
  // Classes that can still be missed while staying at 75%: largest m with attended / (held + m) ≥ 0.75.
  const margin = (s: typeof subjects[number]) => s.currentPercent === null ? null : Math.max(0, Math.floor(s.attended * 4 / 3 - s.held));

  // One table, lowest first (W-098 removed the risk chart above it). On phones each row stacks into a card.
  const table = <div className="subject-table-wrap"><table className="subject-table attendance-table">
    <thead><tr><th>Subject</th><th className="num">Attended</th><th className="num">Absent</th><th className="num">Total classes</th><th>Percentage</th><th className="num">Classes left</th><th>To stay at 75%</th></tr></thead>
    <tbody>{[...subjects].sort((a, b) => (a.currentPercent ?? 101) - (b.currentPercent ?? 101)).map((s) => {
      const p = s.currentPercent, tone = p === null ? "info" : p < 75 ? "risk" : p < 80 ? "warn" : "good", m = margin(s);
      return <tr key={s.offeringId}>
        <td><span className="course-code">{s.courseCode}</span><Link className="subject-name" href={`/portal/student/courses/${s.offeringId}`}>{s.courseTitle}</Link></td>
        <td className="num">{s.attended}</td>
        <td className="num">{s.absent}</td>
        <td className="num">{s.held}</td>
        <td><div className="pct-cell"><span className={`pct-bar tone-${tone}`}><i style={{ width: `${Math.min(100, p ?? 0)}%` }}/></span><b className={`tone-text-${tone}`}>{attendancePercent(p)}</b></div></td>
        <td className="num">{s.futureClasses}</td>
        <td>{p === null ? <span className="muted">Not available</span> : p < 75 ? ((s.recovery?.needed ?? Infinity) > s.futureClasses ? <span className="tag tone-risk" title={`Needs ${s.recovery?.needed ?? "more"} classes in a row; only ${s.futureClasses} remain`}>Can’t reach 75% this term</span> : <span className="tag tone-risk">Attend next {s.recovery?.needed}</span>) : m ? <span className="tag tone-good">Can miss {m}</span> : <span className="tag tone-warn">Can’t miss any</span>}</td>
      </tr>;
    })}</tbody>
    {counted.length > 0 && <tfoot><tr><td><b>Overall</b></td><td className="num">{attended}</td><td className="num">{counted.reduce((a, s) => a + s.absent, 0)}</td><td className="num">{held}</td><td><b>{attendancePercent(overall)}</b></td><td className="num">{subjects.reduce((a, s) => a + s.futureClasses, 0)}</td><td>{below ? `${below} below 75%` : "All on track"}</td></tr></tfoot>}
  </table></div>;

  return <>
    <Tabs title={<h1>Attendance</h1>} label="Attendance sections" panels={[
      { id: "subjects", label: "By subject", icon: "pulse", count: subjects.length, content: <>{table}<p className="reference-note">Only finalized, non-cancelled classes count; excused classes don’t. <Link href="/policies/attendance">Attendance policy</Link></p></> },
      { id: "recovery", label: "Plan a recovery", icon: "spark", content: <AcademicAttendance subjects={subjects} initialSubject={[...counted].sort((a, b) => a.currentPercent! - b.currentPercent!)[0]?.courseCode} hideSummary hideUpcoming/> },
    ]}/>
  </>;
}
