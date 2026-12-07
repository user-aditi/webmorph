import Link from "next/link";
import {requirePortalRole} from "../../../../services/portal-session";
import {getDatabase} from "../../../../services/database";
import {morphHref} from "../../../../morph/slots";
import { academicNow } from "../../../../services/clock";
import { TabBoard } from "../../../../components/ui/tab-board";
export const metadata={title:"Weekly timetable"};
const clock=(m:number)=>`${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
const days=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
// Weekday (1 = Monday) and minute of day in the campus time zone.
function campusNow(){const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(academicNow());const get=(t:string)=>parts.find(p=>p.type===t)?.value??"";return {weekday:["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].indexOf(get("weekday"))+1,minute:Number(get("hour"))*60+Number(get("minute"))};}
export default async function Timetable(){
 const {active}=await requirePortalRole("student","/portal/student/timetable");
 const slots=await getDatabase().studentTimetableSlot.findMany({where:{offering:{institutionId:active.institutionId,status:"active",enrollments:{some:{studentMembershipId:active.id}}}},include:{offering:{include:{course:true,faculty:{include:{user:{select:{name:true}}}}}}},orderBy:{startMinute:"asc"}});
 const now=campusNow(),hours=slots.reduce((t,s)=>t+s.durationMinute,0)/60,subjects=new Set(slots.map(s=>s.offering.course.code)).size;
 const todays=slots.filter(s=>s.weekday===now.weekday),next=todays.find(s=>s.startMinute+s.durationMinute>now.minute);
 const first=slots.length?Math.min(...slots.map(s=>Math.floor(s.startMinute/60)*60)):540,last=slots.length?Math.max(...slots.map(s=>s.startMinute+s.durationMinute)):1020;
 const rows=Array.from({length:Math.max(1,Math.ceil((last-first)/60))},(_,i)=>first+i*60);
 return <><header className="page-heading"><div><h1>Timetable</h1></div><div className="actions"><Link className="primary-button" href={morphHref("Can I skip tomorrow's classes?")}>Can I skip tomorrow?</Link></div></header>
 <div className="stat-row week-stats"><div className="stat"><span className="stat-label">Classes a week</span><span className="stat-value">{slots.length}</span></div><div className="stat"><span className="stat-label">Contact hours</span><span className="stat-value">{hours%1?hours.toFixed(1):hours}</span></div><div className="stat"><span className="stat-label">Subjects</span><span className="stat-value">{subjects}</span></div><div className="stat"><span className="stat-label">{now.weekday<=6&&now.weekday>0?`Today · ${days[now.weekday-1]}`:"Today"}</span><span className="stat-value" style={{fontSize:"1.25rem"}}>{next?`${next.offering.course.code} at ${clock(next.startMinute)}`:todays.length?"Done for today":"No classes"}</span></div></div>
 <div className="data-table-wrap timetable-wrap" role="region" aria-label="Weekly class grid" tabIndex={0}><table className="weekly-timetable"><thead><tr><th scope="col">Time</th>{days.map((d,i)=><th scope="col" key={d} className={i+1===now.weekday?"is-today":undefined} aria-current={i+1===now.weekday?"date":undefined}>{d}</th>)}</tr></thead>
 <tbody>{rows.map(time=><tr key={time}><th scope="row">{clock(time)}</th>{days.map((_,i)=>{const day=i+1;const cell=slots.filter(s=>s.weekday===day&&s.startMinute>=time&&s.startMinute<time+60);return <td key={day} className={day===now.weekday?"is-today":undefined}>{cell.length?cell.map(s=>{const live=day===now.weekday&&now.minute>=s.startMinute&&now.minute<s.startMinute+s.durationMinute;return <Link className={"class-slot"+(live?" is-now":"")} href={`/portal/student/courses/${s.offeringId}`} key={s.id}><strong>{s.offering.course.code}{live?" · now":""}</strong><span>{s.offering.course.title}</span><small>{clock(s.startMinute)}–{clock(s.startMinute+s.durationMinute)} · {s.room}</small><small>{s.offering.faculty.user.name}</small></Link>;}):null}</td>;})}</tr>)}</tbody></table></div>
 {slots.length>0&&<TabBoard className="day-board" label="Day" initial={`d${now.weekday>=1&&now.weekday<=6?now.weekday:1}`} tabs={days.map((d,i)=>[`d${i+1}`,d.slice(0,3)] as const)}>
  {days.map((d,i)=>{const list=slots.filter(s=>s.weekday===i+1);return <section key={d} data-panel={`d${i+1}`} className="day-agenda" aria-label={d}><h2>{d}{i+1===now.weekday&&<span className="tag">Today</span>}</h2>{list.length?<ol>{list.map(s=>{const live=i+1===now.weekday&&now.minute>=s.startMinute&&now.minute<s.startMinute+s.durationMinute;return <li key={s.id} className={live?"is-now":undefined}><time>{clock(s.startMinute)}</time><Link href={`/portal/student/courses/${s.offeringId}`}><b>{s.offering.course.code}{live?" · now":""}</b><span>{s.offering.course.title}</span><small>until {clock(s.startMinute+s.durationMinute)} · {s.room} · {s.offering.faculty.user.name}</small></Link></li>;})}</ol>:<p className="muted">No classes.</p>}</section>;})}
 </TabBoard>}
 {!slots.length&&<p className="empty-state">No class timetable has been assigned yet.</p>}
 <p className="reference-note">Project-authored demonstration class schedule, linked to your enrolled subjects. Times are campus time (IST).</p></>;
}
