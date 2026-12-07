import Link from "next/link";
import {requirePortalRole} from "../../../../services/portal-session";
import {getDatabase} from "../../../../services/database";
import {getCurrentTerm} from "../../../../domain/portal-queries";
import {buildLedger,semesterSummary} from "../../../../domain/fee-ledger";
import {morphHref} from "../../../../morph/slots";
import {PrintButton} from "../../../../components/ui/print-button";
import { academicToday } from "../../../../services/clock";
import { CountUp } from "../../../../components/ui/count-up";
export const metadata={title:"Fees"};
const day=(iso:string)=>new Date(iso+"T12:00:00Z").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"});
const amt=(paise:number)=>(Math.abs(paise)/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const rupees=(paise:number)=>`₹${amt(paise)}`;
const bal=(paise:number)=>paise===0?"0.00":`${amt(paise)} ${paise>0?"Dr":"Cr"}`;
export default async function Fees(){
 const access=await requirePortalRole("student","/portal/student/fees"),{active}=access,db=getDatabase();
 const [term,rows,charges]=await Promise.all([getCurrentTerm(active.institutionId),db.studentFeeLine.findMany({where:{studentMembershipId:active.id},orderBy:[{dueOn:"asc"},{head:"asc"}]}),db.portalCharge.findMany({where:{studentMembershipId:active.id,institutionId:active.institutionId},orderBy:{createdAt:"asc"},take:50})]);
 const termOrder=[...new Set(rows.map(r=>r.termId))];
 const ledger=buildLedger(rows,charges,termOrder);
 const roll=active.profile?.universityNumber??null;
 const owing=ledger.balancePaise>0;
 const summary=semesterSummary(ledger,term?.name??null,academicToday());
 const slug=(k:string)=>"sem-"+k.toLowerCase().replace(/[^a-z0-9]+/g,"-");
 // Newest semester first; each semester's own entries stay in date order with the running balance.
 const shown=ledger.groups.map((g,i)=>({g,i})).sort((a,b)=>Number(b.g.key===term?.name)-Number(a.g.key===term?.name)||(a.g.key==="Other charges"?1:0)-(b.g.key==="Other charges"?1:0)||b.i-a.i);
 const statusLabel={paid:"Paid",credit:"In credit",due:"Due",overdue:"Overdue"} as const;
 // The balance leads (docs/34 phase 3): what is due, since when, and how much of what was charged is paid.
 const overdue=summary.filter(r=>r.status==="overdue").map(r=>r.dueBy).filter(Boolean).sort()[0]??null;
 const paidShare=ledger.debitPaise?Math.min(1,ledger.creditPaise/ledger.debitPaise):1;
 const whole=(paise:number)=>`₹${Math.round(Math.abs(paise)/100).toLocaleString("en-IN")}`;
 return <><header className="page-heading"><div><h1>Fees</h1></div></header>
 <p className="print-only statement-head">Fee statement · {access.user.name}{roll?` · ${roll}`:""} · printed {day(academicToday())} · project-authored example records, not an official university document</p>
 <div className="fee-lead">
  <section className={`fee-balance${overdue?" is-overdue":""}`} aria-labelledby="balance-title">
   <svg className="fee-ring" viewBox="0 0 120 120" role="img" aria-label={`${Math.round(paidShare*100)}% of all charges paid`}><circle className="ring-track" cx="60" cy="60" r="50"/><circle className="ring-fill" cx="60" cy="60" r="50" pathLength={1} style={{strokeDasharray:`${paidShare} 1`}}/><text x="60" y="58" textAnchor="middle" className="ring-figure">{Math.round(paidShare*100)}%</text><text x="60" y="76" textAnchor="middle" className="ring-label">paid</text></svg>
   <div className="fee-balance-text">
    <h2 id="balance-title" className="eyebrow">{owing?"Balance due":ledger.balancePaise<0?"In credit":"Nothing due"}</h2>
    <p className="fee-figure"><CountUp value={whole(ledger.balancePaise)}/></p>
    <p className="fee-when">{overdue?<span className="tag tone-risk">Overdue since {day(overdue)}</span>:owing&&ledger.nextDue?<span className="tag tone-warn">Pay by {day(ledger.nextDue)}</span>:<span className="tag tone-good">All settled</span>}</p>
    <div className="fee-actions"><Link className="primary-button" href={morphHref("How much fee is pending and when is it due?")}>Explain my dues</Link><PrintButton label="Print statement"/></div>
   </div>
  </section>
  {summary.length>0&&<section className="fee-semesters" aria-labelledby="fee-summary-title">
   <h2 id="fee-summary-title" className="sr-only">Fees by semester</h2>
   <ul>{summary.map(r=><li key={r.key} data-current={r.current||undefined} data-status={r.status}>
    <a href={"#"+slug(r.key)}><b>{r.title}</b>{r.current&&<span className="tag tone-info">Current</span>}</a>
    <dl><div><dt>Charged</dt><dd>{whole(r.chargedPaise)}</dd></div><div><dt>Paid</dt><dd>{whole(r.paidPaise)}</dd></div><div><dt>Balance</dt><dd>{whole(r.balancePaise)}</dd></div></dl>
    <span className={"tag tone-"+(r.status==="paid"||r.status==="credit"?"good":r.status==="overdue"?"risk":"warn")}>{statusLabel[r.status]}{r.dueBy&&r.status!=="paid"?` · by ${day(r.dueBy)}`:""}</span>
   </li>)}</ul>
   <p className="fee-all">All semesters: charged {whole(ledger.debitPaise)} · paid {whole(ledger.creditPaise)} · balance {whole(ledger.balancePaise)}</p>
  </section>}
 </div>
 <nav className="fee-chips" aria-label="Jump to a semester in the statement">{shown.map(({g})=><a key={g.key} href={"#"+slug(g.key)}>{g.title}</a>)}</nav>
 <section className="ledger" aria-labelledby="ledger-title">
  <header className="ledger-head">
   <div className="ledger-id"><small>Statement of account</small><h2 id="ledger-title">{access.user.name}</h2><dl><div><dt>Roll no.</dt><dd>{roll??"—"}</dd></div><div><dt>Current term</dt><dd>{term?.name??"—"}</dd></div><div><dt>Entries</dt><dd>{ledger.groups.reduce((t,g)=>t+g.entries.length,0)}</dd></div></dl></div>
   <dl className="ledger-totals">
    <div><dt>Total charged</dt><dd>{rupees(ledger.debitPaise)}</dd></div>
    <div><dt>Total paid</dt><dd>{rupees(ledger.creditPaise)}</dd></div>
    <div className={owing?"is-due":"is-clear"}><dt>{owing?"Balance due":ledger.balancePaise<0?"In credit":"Nothing due"}</dt><dd>{rupees(ledger.balancePaise)}{owing&&ledger.nextDue&&<small>Pay by {day(ledger.nextDue)}</small>}</dd></div>
   </dl>
  </header>
  {ledger.groups.length?<div className="ledger-wrap"><table className="ledger-table">
   <caption className="sr-only">Fee ledger, newest semester first; entries within a semester in date order. Dr means you owe; Cr means you are in credit.</caption>
   <thead><tr><th scope="col">Date</th><th scope="col">Particulars</th><th scope="col" className="num">Debit (₹)</th><th scope="col" className="num">Credit (₹)</th><th scope="col" className="num">Balance (₹)</th></tr></thead>
   {shown.map(({g,i:gi})=><tbody key={g.key} id={slug(g.key)}>
    <tr className="ledger-group"><th colSpan={5} scope="rowgroup"><span>{g.title}</span>{g.key===term?.name&&<span className="tag tone-info">Current</span>}</th></tr>
    {gi>0&&<tr className="ledger-carry"><td/><td>Balance brought forward</td><td/><td/><td className="num">{bal(ledger.groups[gi-1].closingPaise)}</td></tr>}
    {g.entries.map(e=><tr key={e.id} data-kind={e.debitPaise?"debit":"credit"} data-open={e.open||undefined}>
     <td className="ledger-date">{day(e.date)}</td>
     <td><span className="ledger-part">{e.particulars}</span>{(e.reference||e.note)&&<small>{e.reference?`Receipt ${e.reference}`:""}{e.reference&&e.note?" · ":""}{e.note?<span className="ledger-due">{e.note.replace(/\d{4}-\d{2}-\d{2}/,m=>day(m))}</span>:null}</small>}</td>
     <td className="num">{e.debitPaise?amt(e.debitPaise):""}</td>
     <td className="num credit">{e.creditPaise?amt(e.creditPaise):""}</td>
     <td className="num ledger-bal">{bal(e.balancePaise)}</td>
    </tr>)}
    <tr className="ledger-sub"><td/><td>{g.title} total</td><td className="num">{amt(g.debitPaise)}</td><td className="num">{amt(g.creditPaise)}</td><td className="num">{bal(g.closingPaise)}</td></tr>
   </tbody>)}
   <tfoot><tr><td/><td>Closing balance</td><td className="num">{amt(ledger.debitPaise)}</td><td className="num">{amt(ledger.creditPaise)}</td><td className="num">{bal(ledger.balancePaise)}</td></tr></tfoot>
  </table></div>:<p className="empty-state">No fee entries yet.</p>}
  <footer className="ledger-foot"><span><b>Dr</b> you owe · <b>Cr</b> you are in credit</span><span>Demonstration ledger. This portal does not take payments; pay at the Accounts Section or through the university’s payment channel.</span></footer>
 </section></>;
}
