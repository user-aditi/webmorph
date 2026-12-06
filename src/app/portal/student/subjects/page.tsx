import Link from "next/link";
import { subjectHref } from "../../../../morph/links";
import {requirePortalRole} from "../../../../services/portal-session";
import {listTeaching} from "../../../../domain/portal-work-queries";
import {Icon} from "../../../../components/ui/icon";
import {readSnapshot} from "../../../../morph/server/snapshot";
import {attendancePercent} from "../../../../domain/percent";
export const metadata={title:"Subjects"};
const short=(iso:string)=>new Date(iso+"T12:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"UTC"});
export default async function Subjects(){
 const access=await requirePortalRole("student","/portal/student/subjects");
 const [courses,snapshot]=await Promise.all([listTeaching(access.active),readSnapshot(access.active,access.user.id)]);
 return <>
  <header className="page-heading"><div><h1>Your subjects this semester</h1></div>{snapshot.fees.term&&<span className="heading-term">{snapshot.fees.term}</span>}</header>
  {courses.length?<div className="subject-table-wrap"><table className="subject-table">
   <thead><tr><th>Subject</th><th>Faculty</th><th className="num">Credits</th><th>Attendance</th><th>Next exam</th><th className="num">To submit</th><th><span className="sr-only">Actions</span></th></tr></thead>
   <tbody>{courses.map(g=>{const a=snapshot.attendance.find(x=>x.code===g.course.code),e=snapshot.exams.find(x=>x.code===g.course.code),w=snapshot.assignments.filter(x=>x.code===g.course.code);const tone=a?.percent==null?"":a.percent<75?"tone-risk":a.percent<80?"tone-warn":"tone-good";
    return <tr key={g.id}>
     <td><span className="course-code">{g.course.code}</span><b className="subject-name">{g.course.title}</b></td>
     <td>{g.faculty.user.name}</td>
     <td className="num">{g.course.credits}</td>
     <td>{a?.percent==null?<span className="muted">—</span>:<span className={`tag ${tone}`}>{attendancePercent(a.percent)}</span>}</td>
     <td>{e?<>{short(e.date)}<small className="cell-sub">in {e.days} days</small></>:<span className="muted">Not scheduled</span>}</td>
     <td className="num">{w.length?<Link href={subjectHref(g.id,"assignments")} aria-label={`${w.length} to submit in ${g.course.code}`} className={`tag ${w.some(x=>x.overdue)?"tone-risk":"tone-warn"}`}>{w.length}</Link>:<span className="muted">0</span>}</td>
     <td className="row-action"><Link className="secondary-button" href={`/portal/student/courses/${g.id}`}>View more</Link></td>
    </tr>;})}</tbody>
  </table></div>:<div className="empty-state">No subjects are linked to your account.</div>}
  {courses.length>0&&<section className="subject-papers" aria-label="Practice papers"><span className="service-icon"><Icon name="exam"/></span><div><b>Practice papers</b><small>One paper per subject, built from its current syllabus units.</small></div><Link className="secondary-button" href="/portal/student/pyqs">View practice papers</Link></section>}
 </>;
}
