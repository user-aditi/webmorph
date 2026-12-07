import Link from "next/link";
import { subjectHref } from "../../../../morph/links";
import {requirePortalRole} from "../../../../services/portal-session";
import {getDatabase} from "../../../../services/database";
import {readStudentResults,studentOfferingScope} from "../../../../domain/student-academics";
import {gradeFor} from "../../../../domain/student-academic-math";
import {marksSchema} from "../../../../contracts/student-work";
import {examComponents} from "../../../../domain/exam-plan";
export const metadata={title:"Results"};
const find=(rows:{assessment:string;obtained:number|null;maximum:number}[],label:string)=>rows.find(r=>r.assessment.toLowerCase()===label.toLowerCase())??null;

export default async function Results(){
 const {active}=await requirePortalRole("student","/portal/student/results");
 const [results,current]=await Promise.all([readStudentResults(active),getDatabase().portalOffering.findMany({where:studentOfferingScope(active),include:{course:true,term:true,subjectRecords:{where:{studentMembershipId:active.id}}},orderBy:{course:{code:"asc"}}})]);
 const termName=current[0]?.term.name;
 // Current semester: each component is shown as recorded; the final total is only computed when every component is in.
 const rows=current.map(o=>{const parsed=marksSchema.safeParse(o.subjectRecords[0]?.marks??[]);const marks=parsed.success?parsed.data:[];
  const cells=examComponents.map(c=>({c,m:find(marks,c.label)}));
  const missing=cells.filter(x=>!x.m||x.m.obtained===null);
  const sofar=cells.reduce((n,x)=>n+(x.m?.obtained??0),0),maxSoFar=cells.reduce((n,x)=>n+(x.m&&x.m.obtained!==null?x.m.maximum:0),0);
  const total=missing.length?null:sofar,max=cells.reduce((n,x)=>n+(x.m?.maximum??0),0);
  return {o,cells,missing,sofar,maxSoFar,total,grade:total!==null&&max?gradeFor(total,max):null};});
 const previous=[...results.terms].filter(t=>t.name!==termName).reverse();
 const pastSheets=await getDatabase().studentSubjectRecord.findMany({where:{studentMembershipId:active.id,offeringId:{in:previous.flatMap(t=>t.rows.map(r=>r.offeringId))}}});
 const sheetFor=(offeringId:string)=>{const parsed=marksSchema.safeParse(pastSheets.find(x=>x.offeringId===offeringId)?.marks??[]);return parsed.success?parsed.data:[];};
 // One column layout for every semester, so marks line up from table to table.
 const head=()=><><colgroup><col className="c-subject"/>{examComponents.map(c=><col key={c.key} className="c-mark"/>)}<col className="c-total"/><col className="c-credits"/><col className="c-result"/></colgroup>
  <thead><tr><th scope="col">Subject</th>{examComponents.map(c=><th key={c.key} scope="col" className="num">{c.short}<small className="cell-sub">out of {c.weight.split(" ")[0]}</small></th>)}<th scope="col" className="num">Total<small className="cell-sub">out of 100</small></th><th scope="col" className="num">Credits</th><th scope="col">Result</th></tr></thead></>;
 const mark=(m:{obtained:number|null}|null,awaited:string)=>m&&m.obtained!==null?<b>{m.obtained}</b>:<span className="tag">{awaited}</span>;
 // SGPA by semester, oldest first, for the trend line (released semesters only).
 const trend=results.terms.filter(t=>t.gpa!==null&&t.gpa!==undefined).map(t=>({name:t.name,gpa:t.gpa as number}));
 const tw=320,th=120,pad=18,lo=Math.max(0,Math.floor(Math.min(...trend.map(t=>t.gpa),10))-1),hi=10;
 const tx=(i:number)=>trend.length<2?tw/2:pad+i*(tw-2*pad)/(trend.length-1),ty=(g:number)=>th-pad-(g-lo)/(hi-lo)*(th-2*pad);
 const stack=(cells:{c:{key:string;short:string};m:{obtained:number|null;maximum:number}|null}[])=><span className="mark-stack" aria-hidden="true">{cells.map(({c,m})=><i key={c.key} data-part={c.key} style={{width:`${m&&m.obtained!==null?m.obtained:0}%`}}/>)}</span>;
 return <>
  <header className="page-heading results-heading"><div><h1>Results</h1></div>
   <dl className="result-stats" aria-label="Cumulative result">
    <div className="lead"><dt>CGPA so far</dt><dd>{results.gpa?.toFixed(2)??"—"}</dd></div>
    <div><dt>Credits earned</dt><dd>{results.credits}</dd></div>
    <div><dt>Backlogs</dt><dd>{results.backlogs??"—"}</dd></div>
   </dl>
   {trend.length>0&&<figure className="sgpa-trend">
    <svg viewBox={`0 0 ${tw} ${th}`} role="img" aria-label={`SGPA by semester: ${trend.map(t=>`${t.name} ${t.gpa.toFixed(2)}`).join(", ")}`}>
     {[lo,(lo+hi)/2,hi].map(g=><line key={g} className="trend-grid" x1={pad} x2={tw-pad} y1={ty(g)} y2={ty(g)}/>)}
     {trend.length>1&&<polyline className="trend-line" pathLength={1} points={trend.map((t,i)=>`${tx(i)},${ty(t.gpa)}`).join(" ")}/>}
     {trend.map((t,i)=><g key={t.name}><circle className="trend-dot" cx={tx(i)} cy={ty(t.gpa)} r={4}/><text className="trend-label" x={tx(i)} y={ty(t.gpa)-9} textAnchor="middle">{t.gpa.toFixed(2)}</text></g>)}
    </svg>
    <figcaption>SGPA by semester</figcaption>
   </figure>}
  </header>

  <section aria-labelledby="current-title">
   <h2 id="current-title" className="section-title">Current semester</h2>
   {rows.length?<div className="subject-table-wrap term-block" role="region" aria-label={`Marks, ${termName}`} tabIndex={0}><div className="term-head"><b>{termName}</b><span>SGPA <strong>pending</strong></span></div><table className="subject-table marks-table">
    {head()}
    <tbody>{rows.map(r=><tr key={r.o.id}>
     <td><span className="course-code">{r.o.course.code}</span><Link className="subject-name" href={subjectHref(r.o.id, "marks")}>{r.o.course.title}</Link></td>
     {r.cells.map(({c,m})=><td key={c.key} className="num" data-label={c.short}>{mark(m,"Awaited")}</td>)}
     <td className="num mark-total" data-label="Total">{stack(r.cells)}{r.total!==null?<b>{r.total}</b>:<span className="muted" title="Marks recorded so far">{r.sofar}/{r.maxSoFar} so far</span>}</td>
     <td className="num">{r.o.course.credits}</td>
     <td>{r.grade?<span className={`tag ${r.grade.points?"tone-good":"tone-risk"}`}>{r.grade.grade} · {r.grade.points} points</span>:<span className="tag tone-warn">Pending · {r.missing.map(x=>x.c.short).join(", ")}</span>}</td>
    </tr>)}</tbody>
   </table></div>:<p className="empty-state">No subjects this semester.</p>}
  </section>

  <section aria-labelledby="past-title" style={{marginTop:28}}>
   <h2 id="past-title" className="section-title">Previous semesters</h2>
   {previous.length?previous.map(term=><details key={term.id} className="term-fold"><summary><b>{term.name}</b><span>SGPA <strong>{term.gpa?.toFixed(2)??"—"}</strong></span><span className="term-chips">{term.rows.slice(0,6).map(r=>r.published?<span key={r.id} className={`grade-chip ${r.points?"":"is-fail"}`}>{r.grade}</span>:null)}</span></summary><div className="subject-table-wrap term-block" role="region" aria-label={`Marks, ${term.name}`} tabIndex={0}><table className="subject-table marks-table">
    {head()}
    <tbody>{term.rows.map(r=>{const sheet=sheetFor(r.offeringId);return <tr key={r.id}>
     <td><span className="course-code">{r.courseCode}</span><span className="subject-name">{r.courseTitle}</span></td>
     {examComponents.map(c=><td key={c.key} className="num">{r.published?mark(find(sheet,c.label),"—"):<span className="muted">—</span>}</td>)}
     <td className="num">{r.published?<b>{r.marks}</b>:"—"}</td>
     <td className="num">{r.credits}</td>
     <td>{r.published?<span className={`tag ${r.points?"tone-good":"tone-risk"}`}>{r.grade} · {r.points} points</span>:<span className="tag">Not released</span>}</td>
    </tr>;})}</tbody>
   </table></div></details>):<p className="empty-state">No earlier results recorded.</p>}
  </section>

  <p className="reference-note">CGPA is credit-weighted across released results only. The current semester counts once its final result is declared.</p>
 </>;
}
