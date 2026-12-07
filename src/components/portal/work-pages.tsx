import Link from "next/link";
import {notFound} from "next/navigation";
import {requirePortalRole} from "../../services/portal-session";
import {HttpError} from "../../services/http";
import {requestLabels,requestKinds,requestStatusLabels,requestStatuses,type RequestStatus,allowedRequestTransition} from "../../contracts/portal-work";
import {listRequests,requestDetail,requestPolicies} from "../../domain/portal-work-queries";
import {WorkActionForm} from "./work-action-form";
import {Breadcrumbs} from "../site/page-parts";
import {Icon,type IconName} from "../ui/icon";
import {RouteSheet} from "../ui/route-sheet";

type Params=Record<string,string|string[]|undefined>;
const one=(v:string|string[]|undefined)=>typeof v==="string"&&v.length<=100?v:undefined;
const date=(d:Date)=>d.toLocaleDateString("en-IN",{timeZone:"UTC",dateStyle:"medium"});
const time=(d:Date)=>d.toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"});
export function WorkStatus({status}:{status:string}){return <span className={`status-pill work-status work-${status}`}>{requestStatusLabels[status as RequestStatus]??(status==="posted"?"Open":status==="reversed"?"Reversed":status==="active"?"Active":"Archived")}</span>;}
const kindInfo:Record<typeof requestKinds[number],{icon:IconName;title:string;blurb:string}>={
  bonafide:{icon:"award",title:"Bonafide certificate",blurb:"Proof that you are enrolled — for scholarships, banks or visas."},
  transcript:{icon:"book",title:"Transcript",blurb:"An official record of your grades and credits."},
  leave:{icon:"calendar",title:"Leave",blurb:"Approved absence for medical or personal reasons."},
};
const steps=["submitted","in_review","resolved"] as const;
function Progress({status}:{status:string}){
  const end=status==="rejected"||status==="withdrawn";const at=status==="needs_information"?1:steps.indexOf(status as typeof steps[number]);
  return <ol className="req-progress" aria-label={`Status: ${requestStatusLabels[status as RequestStatus]??status}`}>{steps.map((s,i)=><li key={s} data-done={!end&&i<=at?"yes":undefined} data-current={!end&&i===at?"yes":undefined}>{i===2&&end?requestStatusLabels[status as RequestStatus]:i===1&&status==="needs_information"?"Needs info":requestStatusLabels[s]}</li>)}</ol>;
}
export async function ServiceWorkPage({role,params}:{role:"student";params:Params}){
  const {active}=await requirePortalRole(role,`/portal/${role}/requests`);
  const status=one(params.status),after=one(params.after),kind=requestKinds.find(k=>k===one(params.new)),[result,policies]=await Promise.all([listRequests(active,status,after),requestPolicies(active)]);
  const base=`/portal/${role}/requests`;
  const count=(s:string)=>result.counts.find(c=>c.status===s)?._count._all??0;
  const chosen=kind?policies.find(p=>p.kind===kind):null;
  const filters:[string|undefined,string][]=[[undefined,"All"],["submitted","Submitted"],["in_review","In review"],["needs_information","Needs information"],["resolved","Resolved"]];
  return <><header className="page-heading"><div><h1>Service requests</h1></div></header>
    <section aria-labelledby="new-title"><h2 id="new-title" className="section-title">Start a new request</h2>
      <div className="service-grid">{requestKinds.map(k=><Link key={k} href={`${base}?new=${k}`} scroll={false} className="service-card" aria-current={kind===k?"true":undefined}>
        <span className="service-icon"><Icon name={kindInfo[k].icon}/></span><b>{kindInfo[k].title}</b><small>{kindInfo[k].blurb}</small><span className="service-go">Request <Icon name="arrow" width={14} height={14}/></span>
      </Link>)}</div>
      {chosen&&<RouteSheet title={`${kindInfo[chosen.kind].title} request`} close={base}><div id="new-request" className="new-request">
        {chosen.procedure?<><p className="muted">Follows <Link href={`/policies/${chosen.procedure.policy.slug}?version=${chosen.procedure.version}`}>{chosen.procedure.policy.title}</Link>. Don’t include passwords, ID documents or medical records.</p>
        <WorkActionForm action="request.create" record={{kind:chosen.kind,policyRevisionId:chosen.procedure.id}} label="Submit request"><label>Subject<input name="subject" maxLength={160} required defaultValue={requestLabels[chosen.kind]}/></label><label>Details<textarea name="details" minLength={10} maxLength={3000} rows={4} required placeholder="Purpose and anything the office should know"/></label></WorkActionForm></>
        :<p>The procedure is unavailable. Contact the office before submitting.</p>}</div></RouteSheet>}
    </section>
    <section aria-labelledby="mine-title" style={{marginTop:28}}>
      <div className="board-head"><h2 id="mine-title" className="section-title" style={{margin:0}}>Your requests</h2>
        <nav className="seg" aria-label="Request status">{filters.map(([s,l])=><Link key={l} href={s?`${base}?status=${s}`:base} aria-current={status===s?"page":undefined}>{l}{s&&count(s)?<span>{count(s)}</span>:null}</Link>)}</nav></div>
      {result.items.length?<ul className="req-list">{result.items.map(r=><li key={r.id}>
        <span className="service-icon small"><Icon name={kindInfo[r.kind as typeof requestKinds[number]]?.icon??"inbox"}/></span>
        <div className="req-main"><Link href={`${base}/${r.id}`}><b>{r.subject}</b></Link><small>{requestLabels[r.kind as typeof requestKinds[number]]} · sent {date(r.createdAt)}</small></div>
        <Progress status={r.status}/>
        <Link className="secondary-button" href={`${base}/${r.id}`}>Open</Link>
      </li>)}</ul>:<div className="empty-state"><strong>{status?"Nothing in this view":"No requests yet"}</strong><p>{status?"Choose another status.":"Pick a service above to start one."}</p></div>}
      <nav className="pager" aria-label="Request pages">{after&&<Link className="text-link" href={base+(status?`?status=${status}`:"")}>First page</Link>}{result.next&&<Link className="text-link" href={`${base}?${new URLSearchParams({...(status?{status}:{}),after:result.next})}`}>Next page</Link>}</nav>
    </section>
  </>;
}
export async function RequestWorkDetail({role,id}:{role:"student";id:string}){
  const {active}=await requirePortalRole(role,`/portal/${role}/requests/${id}`);let row;
  try{row=await requestDetail(active,id);}catch(e){if(e instanceof HttpError&&e.status===404)notFound();throw e;}
  const actions=requestStatuses.filter(s=>allowedRequestTransition(row.status,s,role));
  return <><Breadcrumbs trail={[{href:`/portal/${role}/requests`,label:"Service requests"},{label:row.subject}]}/><header className="page-heading"><div><p className="eyebrow">{requestLabels[row.kind as typeof requestKinds[number]]}</p><h1>{row.subject}</h1><p>{row.department.name}</p></div><WorkStatus status={row.status}/></header><div className="req-track"><Progress status={row.status}/></div>
    <div className="role-work-grid"><section className="portal-card"><h2>Request details</h2><p className="preserve-lines">{row.details}</p><p className="account-note">Submitted {time(row.createdAt)} · revision {row.revision}</p><Link className="text-link" href={`/policies/${row.policyRevision.policy.slug}?version=${row.policyRevision.version}`}>Procedure at submission · version {row.policyRevision.version}</Link><h2 className="history-title">Request history</h2><p className="account-note">Most recent 50 updates. Replies here are visible to the applicant and authorized reviewers.</p>{row.messages.length?<ol className="plain-list">{row.messages.map(m=><li key={m.id}><strong>{m.author.user.name} · {requestStatusLabels[m.status as RequestStatus]??m.status}</strong><small>{time(m.createdAt)}</small><p className="preserve-lines">{m.body}</p></li>)}</ol>:<p>No office response yet.</p>}</section>
    <section className="portal-card"><h2>Respond to the office</h2>{row.status==="needs_information"&&<WorkActionForm action="request.reply" record={{id:row.id,revision:row.revision}} label="Send reply"><label>Additional information<textarea name="message" minLength={10} maxLength={2000} required rows={5}/></label></WorkActionForm>}
    {actions.length>0?<WorkActionForm action="request.transition" record={{id:row.id,revision:row.revision}} label="Withdraw request" confirm="Withdraw this request? Its history will be retained."><label>Action<select name="status" required>{actions.map(s=><option key={s} value={s}>{requestStatusLabels[s]}</option>)}</select></label><label>Reason for withdrawal<textarea name="message" minLength={10} maxLength={2000} required rows={5}/></label></WorkActionForm>:<p>{row.status==="needs_information"?"Waiting for additional information from the applicant.":"No further action is available at this stage."}</p>}
    <p className="account-note">Resolution records the office’s outcome. It does not generate an official certificate or deliver a document.</p></section></div>
  </>;
}
