import Link from "next/link";
import {requirePortalRole} from "../../../../services/portal-session";
import {getDatabase} from "../../../../services/database";
import {morphHref} from "../../../../morph/slots";
import {examComponents,semesterPlan,stateLabel,type ExamState} from "../../../../domain/exam-plan";
import { academicNow } from "../../../../services/clock";
import { CountUp } from "../../../../components/ui/count-up";
export const metadata={title:"Exams"};
const tone:Record<ExamState,string>={completed:"tone-good",today:"tone-risk",approaching:"tone-warn",scheduled:"tone-info",tba:""};
const dateOnly=(d:Date)=>d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",timeZone:"Asia/Kolkata"});
const timeOnly=(d:Date)=>d.toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"});
export default async function Exams(){
 const {active}=await requirePortalRole("student","/portal/student/exams");
 const [offerings,records]=await Promise.all([
  getDatabase().portalOffering.findMany({where:{institutionId:active.institutionId,status:"active",enrollments:{some:{studentMembershipId:active.id}}},include:{course:true},orderBy:{course:{code:"asc"}}}),
  getDatabase().studentExam.findMany({where:{offering:{institutionId:active.institutionId,status:"active",enrollments:{some:{studentMembershipId:active.id}}}},orderBy:{startsAt:"asc"}}),
 ]);
 const now=academicNow();
 const subjects=offerings.map(o=>({offering:o,plan:semesterPlan(records.filter(r=>r.offeringId===o.id),now)}));
 // Stage summary across subjects: a stage is done when every subject has completed it.
 const stages=examComponents.map((c,i)=>{const states=subjects.map(s=>s.plan[i].state);const state:ExamState=!states.length?"tba":states.every(x=>x==="completed")?"completed":states.some(x=>x==="today")?"today":states.some(x=>x==="approaching")?"approaching":states.every(x=>x==="tba")?"tba":states.some(x=>x==="scheduled")?"scheduled":"tba";return {c,state};});
 const next=subjects.flatMap(s=>s.plan.filter(p=>p.record&&p.state!=="completed").map(p=>({...p,course:s.offering.course,offeringId:s.offering.id}))).sort((a,b)=>a.record!.startsAt.getTime()-b.record!.startsAt.getTime())[0];
 // Calendar days in India time, so a 9 am exam nine dates away reads "in 9 days" (matches Subjects).
 const ist=(d:Date)=>Date.parse(d.toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}));
 const days=next?Math.max(0,Math.round((ist(next.record!.startsAt)-ist(now))/86400000)):0;
 const inDays=days===0?"today":days===1?"tomorrow":`in ${days} days`;
 // The term as a four-stop track: the line fills to the last stage every subject has completed.
 const doneStages=stages.filter(s=>s.state==="completed").length;
 const longDate=(d:Date)=>d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",timeZone:"Asia/Kolkata"});
 return <><header className="page-heading"><div><h1>Exams</h1></div></header>
 <div className="exam-lead">
  {next?<section className="exam-countdown" aria-labelledby="next-exam-title">
   <p className="eyebrow">Next exam</p>
   <h2 id="next-exam-title"><span className="course-code">{next.course.code}</span> {next.course.title} · {next.component.label}</h2>
   <p className="countdown-figure">{days===0?<b>Today</b>:days===1?<b>Tomorrow</b>:<><b><CountUp value={String(days)}/></b><span>days</span></>}</p>
   <p className="countdown-when">{longDate(next.record!.startsAt)} · {timeOnly(next.record!.startsAt)} · {next.record!.room} · {next.record!.durationMinute} min</p>
   <div className="countdown-actions"><Link className="primary-button" href={morphHref(`Prepare me for my ${next.course.code} exam`)}>Prepare for {next.course.code}</Link><Link className="secondary-button" href={`/portal/student/pyqs/${next.course.code.toLowerCase()}`}>Practice papers</Link></div>
  </section>:<section className="exam-countdown"><p className="eyebrow">Next exam</p><h2>Nothing scheduled</h2><p className="muted">No upcoming exam has a published date yet.</p><div className="countdown-actions"><Link className="secondary-button" href="/portal/student/pyqs">Practice papers</Link></div></section>}
  <ol className="exam-stages exam-track" aria-label="Semester assessment stages" style={{"--done":Math.max(0,doneStages-1)/(stages.length-1)} as React.CSSProperties}>{stages.map(({c,state})=><li key={c.key} data-state={state}><span className="exam-stage-dot" aria-hidden="true"/><b>{c.short}</b><small>{c.label} · {c.weight}</small><span className={`tag ${tone[state]}`}>{stateLabel[state]}</span></li>)}</ol>
 </div>
 <section className="exam-schedule" aria-labelledby="schedule-title"><div className="surface-heading"><h2 id="schedule-title" className="section-title">Exam dates by subject</h2>{next&&<p className="exam-next-note"><span className="exam-next-dot" aria-hidden="true"/>Up next: <b>{next.course.code} {next.component.short}</b> {inDays}</p>}</div>
 <div className="subject-table-wrap"><table className="subject-table exam-table">
  <thead><tr><th>Subject</th>{examComponents.map(c=><th key={c.key}>{c.short}<small className="cell-sub" style={{textTransform:"none",letterSpacing:0,fontWeight:500}}>{c.weight}</small></th>)}<th>Practice papers</th></tr></thead>
  <tbody>{subjects.map(({offering,plan})=>{const rowNext=next?.offeringId===offering.id;return <tr key={offering.id} data-next={rowNext||undefined}><td><span className="course-code">{offering.course.code}</span><Link className="subject-name" href={`/portal/student/courses/${offering.id}`}>{offering.course.title}</Link></td>
   {plan.map(({component,record,state})=>{const isNext=rowNext&&next?.component.key===component.key;return <td key={component.key} data-state={state} data-next={isNext||undefined} data-label={component.short} className="exam-cell">{isNext&&<span className="exam-next-badge">Up next · {inDays}</span>}{record?<>{dateOnly(record.startsAt)}<small className="cell-sub">{timeOnly(record.startsAt)} · {record.room}{isNext?` · ${record.durationMinute} min`:""}</small></>:<span className="muted">TBA</span>}{!isNext&&<span className={`tag ${tone[state]}`}>{stateLabel[state]}</span>}</td>;})}
   <td><Link className="text-link" href={`/portal/student/pyqs/${offering.course.code.toLowerCase()}`}>Practice paper</Link></td>
  </tr>;})}</tbody>
 </table></div>
 {!subjects.length&&<p className="empty-state">You are not enrolled in any subjects this semester.</p>}</section>
 <p className="reference-note">Demonstration schedule. TBA means the Examination Cell hasn’t published a date yet.</p></>;
}
