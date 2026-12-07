"use client";
import {useState} from "react";
import Link from "next/link";
import {Icon} from "../ui/icon";
import {TabBoard} from "../ui/tab-board";
import {ApplicationsCard,ResumeCard,useStudentWork,type Application} from "./placement-cards";
import type {readStudentEligibility} from "../../domain/student-academics";
type Props={readinessHref?:string;companies:Awaited<ReturnType<typeof readStudentEligibility>>["companies"];profile:{skills:string[];revision:number}|null;resume:{id:string;filename:string;revision:number;size:number}|null;applications:Application[];today:string;initialTab?:string};
type Filter="all"|"eligible"|"applied";
const tone=(s:string)=>s==="Eligible"?"tone-good":s==="Not eligible"?"tone-risk":"tone-warn";
const label=(s:string)=>s[0].toUpperCase()+s.slice(1);
const initials=(n:string)=>n.split(" ").map(w=>w[0]).slice(0,2).join("");

/** Placements: a company board with one-click apply, beside the student's profile and application tracker. */
export function CareerWorkspace({readinessHref,profile,resume,applications,today,companies}:Props){
 const [filter,setFilter]=useState<Filter>("all");
 const {busy,error,message,setMessage,save}=useStudentWork();
 const appliedTo=(name:string)=>applications.find(a=>a.company.toLowerCase()===name.toLowerCase());
 async function apply(c:{name:string;role:string}){if(await save({action:"application.create",creationKey:crypto.randomUUID(),company:c.name,role:c.role,appliedOn:today,status:"applied"},c.name))setMessage(`Applied to ${c.name}. It’s now in your applications.`);}
 const mine=new Set((profile?.skills??[]).map(s=>s.toLowerCase()));
 const shown=companies.filter(c=>filter==="all"||(filter==="eligible"?c.status==="Eligible":Boolean(appliedTo(c.name))));
 const counts:Record<Filter,number>={all:companies.length,eligible:companies.filter(c=>c.status==="Eligible").length,applied:companies.filter(c=>appliedTo(c.name)).length};

 const done=Number(Boolean(resume))+Number((profile?.skills.length??0)>0);
 return <div className="placements">
  <TabBoard className="place-board" label="Show on this page" tabs={[["companies","Companies"],["resume","Resume & skills"],["applications","Applications"]]}>
  <section className="readiness" aria-labelledby="readiness-title">
   <svg className="readiness-ring" viewBox="0 0 64 64" aria-hidden="true"><circle className="ring-track" cx="32" cy="32" r="26"/><circle className="ring-fill" cx="32" cy="32" r="26" pathLength={1} style={{strokeDasharray:`${done/2} 1`}}/></svg>
   <div><h2 id="readiness-title">{done===2?"Ready to apply":`${done} of 2 done`}</h2><p>{done===2?"Your resume and skills are on file.":!resume?"Upload a resume, then list your skills.":"List your skills; companies match on them."} {counts.eligible} of {companies.length} companies accept you.</p></div>
   {readinessHref&&<Link className="secondary-button" href={readinessHref}>Check my readiness</Link>}
  </section>
  <div className="placements-main" data-panel="companies">
   {error&&<p role="alert" className="form-error">{error}</p>}{message&&<p role="status" className="form-notice">{message}</p>}
   <div className="board-head"><h2>Companies hiring</h2>
    <div className="seg" role="group" aria-label="Filter companies">{(["all","eligible","applied"] as Filter[]).map(f=><button key={f} type="button" aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f==="all"?"All":label(f)}<span>{counts[f]}</span></button>)}</div>
   </div>
   <ul className="job-list">{shown.map(c=>{const applied=appliedTo(c.name),blocked=c.status==="Not eligible",skills=c.skills.split(",").map(s=>s.trim());
    return <li key={c.name} className="job">
     <span className="company-logo" aria-hidden="true">{initials(c.name)}</span>
     <div className="job-body">
      <div className="job-title"><h3>{c.name}</h3><span className={`tag ${tone(c.status)}`}>{c.status}</span></div>
      <p className="job-role">{c.role}</p>
      <ul className="job-skills">{skills.map(s=><li key={s} className={mine.has(s.toLowerCase())?"have":undefined} title={mine.has(s.toLowerCase())?"On your profile":"Not on your profile yet"}>{mine.has(s.toLowerCase())&&<Icon name="check" width={12} height={12}/>}{s}</li>)}</ul>
      <details className="job-criteria"><summary>Eligibility criteria</summary><ul>{c.checks.map(check=><li key={check.criterion} data-status={check.status}><b>{check.criterion}</b><span>{check.detail}</span></li>)}</ul></details>
     </div>
     <div className="job-action">{applied?<span className="applied-badge"><Icon name="check"/>{applied.status==="applied"?"Applied":`Applied · ${label(applied.status)}`}</span>:<button type="button" className={blocked?"secondary-button":"primary-button"} disabled={!!busy||blocked} onClick={()=>apply(c)} title={blocked?"Your recorded results don’t meet this company’s criteria":undefined}>{busy===c.name?"Applying…":blocked?"Not eligible":"Apply"}</button>}</div>
    </li>;})}</ul>
   {!shown.length&&<div className="empty-state"><strong>{filter==="applied"?"No applications yet":"No companies match"}</strong></div>}
   <p className="reference-note">Demonstration companies. “Apply” records the application in your tracker; nothing is sent to a company.</p>
  </div>

  <div className="place-resume" data-panel="resume"><ResumeCard profile={profile} resume={resume}/></div>
  <div className="place-apps" data-panel="applications"><ApplicationsCard applications={applications} today={today}/></div>
  </TabBoard>
 </div>;
}
