import Link from "next/link";
import {requirePortalRole} from "../../../../services/portal-session";
import {getPublicCalendar,calendarCategoryLabels,todayInIndia} from "../../../../domain/university/public-queries";
import {Icon,type IconName} from "../../../../components/ui/icon";
import {TabBoard} from "../../../../components/ui/tab-board";
export const metadata={title:"Campus"};
const d=(v:Date,o:Intl.DateTimeFormatOptions)=>v.toLocaleDateString("en-IN",{...o,timeZone:"UTC"});
const span=(a:Date,b:Date)=>{const n=Math.round((b.getTime()-a.getTime())/86400000)+1;return a.getTime()===b.getTime()?d(a,{weekday:"long",day:"numeric",month:"long"}):`${d(a,{day:"numeric",month:"short"})} – ${d(b,{day:"numeric",month:"short"})} · ${n} days`;};
type Place={href:string;icon:IconName;title:string;blurb:string;soon?:boolean};
const resources:{title:string;items:Place[]}[]=[
 {title:"Study",items:[
  {href:"/library",icon:"book",title:"Library",blurb:"Search, borrow and renew books online.",soon:true},
  {href:"/portal/student/pyqs",icon:"exam",title:"Practice papers",blurb:"Subject-wise papers to practise with."},
  {href:"/academics/courses",icon:"layers",title:"Course catalogue",blurb:"Syllabi, outcomes and prerequisites."},
 ]},
 {title:"Around campus",items:[
  {href:"/campus",icon:"building",title:"Facilities",blurb:"Labs, sports, health centre and hostels."},
  {href:"/contact",icon:"person",title:"Offices & contacts",blurb:"Who to reach, where and when."},
  {href:"/help",icon:"info",title:"Help",blurb:"Which office handles what."},
 ]},
 {title:"Rules & paperwork",items:[
  {href:"/policies",icon:"shield",title:"Rules & policies",blurb:"Attendance, exams, fees, hostel and more."},
  {href:"/portal/student/requests",icon:"inbox",title:"Service requests",blurb:"Bonafide, transcript or leave."},
 ]},
];
export default async function Campus({searchParams}:{searchParams:Promise<{month?:string}>}){
 await requirePortalRole("student","/portal/student/campus");
 const {term,events}=await getPublicCalendar({});const today=todayInIndia();
 const key=(v:Date)=>v.toISOString().slice(0,7);
 // A date range appears under every month it touches, so a vacation spanning December and January shows in both.
 const months=new Map<string,typeof events>();
 for(const e of events){for(let m=new Date(Date.UTC(e.startsOn.getUTCFullYear(),e.startsOn.getUTCMonth(),1));m<=e.endsOn;m=new Date(Date.UTC(m.getUTCFullYear(),m.getUTCMonth()+1,1))){const k=key(m);months.set(k,[...(months.get(k)??[]),e]);}}
 const ordered=new Map([...months.entries()].sort(([a],[b])=>a.localeCompare(b)));
 const ahead=events.filter(e=>e.endsOn>=today),next=ahead[0];
 // The month shown: the one asked for, else this month if it has dates, else the month of the next date.
 const asked=(await searchParams).month;
 const month=asked&&ordered.has(asked)?asked:ordered.has(key(today))?key(today):next?key(next.startsOn):[...ordered.keys()][0];
 const inDays=(v:Date)=>{const n=Math.round((v.getTime()-today.getTime())/86400000);return n<=0?"Today":n===1?"Tomorrow":`In ${n} days`;};
 const progress=term?Math.max(0,Math.min(1,(today.getTime()-term.startsOn.getTime())/Math.max(1,term.endsOn.getTime()-term.startsOn.getTime()))):0;
 const stateOf=(e:typeof events[number])=>e.endsOn<today?"past":e.startsOn<=today?"now":e.id===next?.id?"next":"later";
 return <>
  <header className="page-heading"><div><h1>Campus</h1></div></header>

  <TabBoard className="hub-board" label="Show on this page" tabs={[["calendar","Calendar"],["resources","Resources"]]}>
  <section className="cal-panel" id="calendar" data-panel="calendar" aria-labelledby="cal-panel-title">
   <header className="cal-panel-head">
    <div><h2 id="cal-panel-title">Academic calendar</h2><p>{term?.name??"Current term"} · {events.length} dates · {ahead.length} still ahead</p></div>
    <Link className="text-link" href="/calendar">Other terms and filters</Link>
   </header>
   {term&&<div className="term-progress" role="img" aria-label={`Term ${Math.round(progress*100)}% complete`}>
    <span className="term-progress-bar"><span style={{width:`${progress*100}%`}}/></span>
    <span className="term-progress-ends"><small>{d(term.startsOn,{day:"numeric",month:"short"})}</small><b>{Math.round(progress*100)}% of term done</b><small>{d(term.endsOn,{day:"numeric",month:"short"})}</small></span>
   </div>}
   {events.length?<div className="cal-panel-body">
    <aside className="cal-upnext" aria-label="Coming up">
     <h3 className="mini-title">Coming up</h3>
     <ol>{ahead.slice(0,4).map((e,i)=><li key={e.id} className={i===0?"is-first":undefined}>
      <span className="cal-tile"><b>{d(e.startsOn,{day:"numeric"})}</b><span>{d(e.startsOn,{month:"short"})}</span></span>
      <div><small>{e.startsOn<=today?"Happening now":inDays(e.startsOn)}</small><strong>{e.title}</strong><span>{span(e.startsOn,e.endsOn)}</span></div>
     </li>)}</ol>
     {!ahead.length&&<p className="empty-inline">No more dates this term.</p>}
    </aside>
    <div className="cal-browse">
     <nav className="cal-months" aria-label="Months">{[...ordered.entries()].map(([k,list])=><Link key={k} href={`/portal/student/campus?month=${k}#calendar`} aria-current={k===month?"true":undefined} scroll={false}>
      {d(new Date(k+"-01T00:00:00Z"),{month:"short"})}<small>{list.length}</small></Link>)}</nav>
     <h3 className="cal-browse-title">{d(new Date(month+"-01T00:00:00Z"),{month:"long",year:"numeric"})}</h3>
     <ul className="cal-rows">{(ordered.get(month)??[]).map(e=>{const state=stateOf(e);return <li key={e.id} className={`cal-row cat-${e.category}`} data-state={state}>
      <span className="cal-date"><b>{d(e.startsOn,{day:"numeric"})}</b><span>{d(e.startsOn,{weekday:"short"})}</span></span>
      <div className="cal-main"><strong>{e.title}</strong><small>{span(e.startsOn,e.endsOn)}</small></div>
      <span className="cal-pill">{calendarCategoryLabels[e.category]??e.category}</span>
      {(state==="now"||state==="next")&&<span className={`cal-state ${state}`}>{state==="now"?"Now":"Next"}</span>}
     </li>;})}</ul>
    </div>
   </div>:<p className="empty-state">No published calendar for this term.</p>}
  </section>

  <section id="resources" className="hub-resources" data-panel="resources" aria-labelledby="resources-title">
   <h2 id="resources-title" className="section-title">Resources</h2>
   {resources.map(g=><div key={g.title} className="res-group"><h3 className="mini-title">{g.title}</h3>
    <div className="place-grid">{g.items.map(p=>p.soon?<div key={p.title} className="place-card soon" aria-disabled="true"><span className="service-icon"><Icon name={p.icon}/></span><b>{p.title}<span className="tag">Coming soon</span></b><small>{p.blurb}</small></div>
     :<Link key={p.title} href={p.href} className="place-card"><span className="service-icon"><Icon name={p.icon}/></span><b>{p.title}<Icon name="arrow" width={16} height={16}/></b><small>{p.blurb}</small></Link>)}</div>
   </div>)}
  </section>
  </TabBoard>
 </>;
}
