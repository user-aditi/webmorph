import Link from "next/link";
import {requirePortalRole} from "../../../../services/portal-session";
import {listTeaching} from "../../../../domain/portal-work-queries";
import {morphHref} from "../../../../morph/slots";
export const metadata={title:"Practice papers"};
export default async function Papers(){const {active}=await requirePortalRole("student","/portal/student/pyqs"),subjects=await listTeaching(active);return <><header className="page-heading"><div><h1>Practice papers</h1></div><div className="actions"><Link className="primary-button" href={morphHref("Prepare me for my next exam")}>Build a prep plan</Link><Link className="secondary-button" href="/portal/student/exams">Exam dates</Link></div></header>
 {subjects.length?<ul className="paper-grid">{subjects.map(s=><li key={s.id}><Link className="paper-card" href={`/portal/student/pyqs/${s.course.code.toLowerCase()}`}><span className="course-code">{s.course.code}</span><h3>{s.course.title}</h3><small>2025 practice paper · {s.course.credits} credits</small><span className="text-link">Open paper</span></Link></li>)}</ul>:<p className="empty-state">No subject papers are available.</p>}
 <p className="reference-note">Project-authored demonstration papers, not archives of a real university’s examinations.</p></>;}
