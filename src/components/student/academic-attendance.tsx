"use client";
import Link from "next/link";
import {useState} from "react";
import type {StudentAttendance} from "../../domain/student-academics";
import {simulateAttendance} from "../../domain/student-academic-math";
import {parseTargetPercent} from "../../contracts/attendance";

export function AcademicAttendance({subjects,initialSubject,initialTargetBasisPoints=7500,hideSummary=false,hideUpcoming=false,missTomorrowOn=null}:{subjects:StudentAttendance;initialSubject?:string;initialTargetBasisPoints?:number;hideSummary?:boolean;hideUpcoming?:boolean;missTomorrowOn?:string|null}) {
 const initial=subjects.find(s=>s.courseCode===initialSubject)??subjects[0];
 const missedCount=(s:StudentAttendance[number]|undefined)=>missTomorrowOn?s?.upcoming.filter(c=>new Date(c.startsAt).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})===missTomorrowOn).length??0:0;
 const [subject,setSubject]=useState(initialSubject??subjects[0]?.courseCode??""),[target,setTarget]=useState(String(initialTargetBasisPoints/100)),[missed,setMissed]=useState(String(missedCount(initial)));
 const selected=subjects.find(s=>s.courseCode===subject)??subjects[0];
 if(!selected)return <section className="surface"><h2>No enrolled attendance records</h2><p>Attendance will appear when classes are linked to your enrolled subjects.</p></section>;
 let simulation=null,error="";
 try{const value=parseTargetPercent(target);if(!/^\d+$/.test(missed))throw new Error();simulation=simulateAttendance(selected,value,Number(missed));}catch{error="Choose a target from 0.01 to 100 and missed classes within the remaining schedule.";}
 return <>
 {!hideSummary&&<div className="data-table-wrap" role="region" aria-label="Enrolled attendance" tabIndex={0}><table className="plain-table"><caption>Finalized class records · current enrolments</caption><thead><tr><th>Subject</th><th>Present / counted</th><th>Attendance</th><th>Attention</th></tr></thead><tbody>{subjects.map(s=><tr key={s.offeringId}><td><Link href={`/portal/student/courses/${s.offeringId}`}>{s.courseCode}</Link><small>{s.courseTitle}</small></td><td>{s.attended} / {s.held}</td><td>{s.currentPercent===null?"Not available":`${s.currentPercent.toFixed(2)}%`}</td><td>{s.unrecorded?`${s.unrecorded} unrecorded`:s.unsupported?"Policy unavailable":!s.held?"No counted classes":s.recovery?.status==="target_met"?"At 75% target":"Below 75%"}</td></tr>)}</tbody></table></div>}
 <div className={hideUpcoming?"recovery-only":"academic-columns"}><section className="surface recovery">
 <div className="recovery-grid">
  <div className="recovery-inputs">
   <label>Subject<select aria-label="Enrolled subject" value={selected.courseCode} onChange={e=>{setSubject(e.target.value);setMissed(String(missedCount(subjects.find(s=>s.courseCode===e.target.value))));}}>{subjects.map(s=><option key={s.offeringId} value={s.courseCode}>{s.courseCode} · {s.courseTitle}</option>)}</select></label>
   <div className="academic-inputs"><label>Target (%)<input type="text" inputMode="decimal" value={target} maxLength={6} onChange={e=>setTarget(e.target.value)}/></label><label>Classes you might miss<input type="number" min={0} max={selected.futureClasses} value={missed} onChange={e=>setMissed(e.target.value)}/></label></div>
   {selected.futureClasses>0&&<label className="skip-slider">What if I skip {/^\d+$/.test(missed)?missed:"0"} of the {selected.futureClasses} classes left?<input type="range" min={0} max={selected.futureClasses} step={1} value={/^\d+$/.test(missed)?Math.min(Number(missed),selected.futureClasses):0} onChange={e=>setMissed(e.target.value)} aria-valuetext={`${missed} classes skipped`}/></label>}
   <dl className="recovery-facts"><div><dt>Now</dt><dd>{selected.currentPercent===null?"—":`${selected.currentPercent.toFixed(1)}%`}</dd></div><div><dt>Attended</dt><dd>{selected.attended}/{selected.held}</dd></div><div><dt>Classes left</dt><dd>{selected.futureClasses}</dd></div></dl>
  </div>
  <div className="recovery-result" role="status">
   {error?<p className="form-error">{error}</p>:!selected.complete?<p className="form-notice">{selected.unrecorded?"Some classes have no recorded mark yet, so recovery can’t be worked out.":selected.unsupported?"The policy for these records is unavailable.":"No counted classes yet."}</p>:simulation&&<>
    {(()=>{const ok=simulation.status==="target_met",blocked=simulation.status==="not_reachable"||simulation.feasibility==="not_feasible";return <>
     <span className={`tag ${ok?"tone-good":blocked?"tone-risk":"tone-warn"}`}>{ok?"On target":blocked?"Not reachable":"Recovery needed"}</span>
     <b className="recovery-big">{ok?"You’re fine":blocked?"Can’t recover":`Attend ${simulation.needed}`}</b>
     <p>{ok?`Even after missing ${missed}, you stay at ${simulation.afterMissingPercent.toFixed(1)}%.`:blocked?`You’d need ${simulation.needed ?? "more"} classes in a row, but only ${selected.futureClasses - Number(missed)} remain.`:`Attend the next ${simulation.needed} classes in a row to get back to ${target}%. After missing ${missed}, you’d be at ${simulation.afterMissingPercent.toFixed(1)}%.`}</p>
    </>;})()}
   </>}
  </div>
 </div>
 <p className="reference-note">A simulation only. It never changes your records. <Link href="/policies/attendance">Attendance policy</Link></p></section>
 {!hideUpcoming&&<section className="surface"><h2>Next classes</h2><p className="muted">{selected.courseCode}</p><ul className="productive-list">{selected.upcoming.map(s=><li key={s.id}><div><strong>{new Date(s.startsAt).toLocaleString("en-IN",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Kolkata"})}</strong><small>{s.room}</small></div></li>)}</ul>{!selected.upcoming.length&&<p>No future classes are recorded.</p>}<details className="compact-disclosure"><summary>Recent class records</summary><ul className="productive-list">{selected.history.map(s=><li key={s.id}><span>{new Date(s.startsAt).toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"Asia/Kolkata"})}</span><span>{s.status!=="finalized"?s.status:s.mark??"Unrecorded"}</span></li>)}</ul></details></section>}</div>
 </>;
}
