import Link from "next/link";
import {requirePortalRole} from "../../../../services/portal-session";
import {getDatabase} from "../../../../services/database";
import {getCurrentTerm} from "../../../../domain/portal-queries";
import {buildLedger,semesterSummary} from "../../../../domain/fee-ledger";
import {morphHref} from "../../../../morph/slots";
import {PrintButton} from "../../../../components/ui/print-button";
import { academicToday } from "../../../../services/clock";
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
 return <><header className="page-heading"><div><h1>Fees</h1></div><div className="actions"><PrintButton label="Print statement"/><Link className="secondary-button" href={morphHref("How much fee is pending and when is it due?")}>Explain my dues</Link></div></header>
 <p className="print-only statement-head">Fee statement · {access.user.name}{roll?` · ${roll}`:""} · printed {day(academicToday())} · project-authored example records, not an official university document</p>
 {summary.length>0&&<section className="surface fee-summary" aria-labelledby="fee-summary-title">
  <div className="surface-heading"><h2 id="fee-summary-title">All semesters</h2><span className="muted">Current semester first</span></div>
  <div className="subject-table-wrap"><table className="subject-table fee-summary-table">
   <caption className="sr-only">Fees charged, paid and outstanding for each semester.</caption>
   <colgroup><col/><col className="c-num"/><col className="c-num"/><col className="c-num"/><col className="c-status"/></colgroup>
   <thead><tr><th scope="col">Semester</th><th scope="col" className="num">Charged</th><th scope="col" className="num">Paid</th><th scope="col" className="num">Balance</th><th scope="col">Status</th></tr></thead>
   <tbody>{summary.map(r=><tr key={r.key} data-current={r.current||undefined}>
    <th scope="row"><a href={"#"+slug(r.key)}>{r.title}</a>{r.current&&<span className="tag tone-info">Current</span>}</th>
    <td className="num">{rupees(r.chargedPaise)}</td><td className="num">{rupees(r.paidPaise)}</td><td className="num">{rupees(r.balancePaise)}</td>
    <td><span className={"tag tone-"+(r.status==="paid"||r.status==="credit"?"good":r.status==="overdue"?"risk":"warn")}>{statusLabel[r.status]}{r.dueBy&&r.status!=="paid"?` · by ${day(r.dueBy)}`:""}</span></td>
   </tr>)}</tbody>
   <tfoot><tr><th scope="row">All semesters</th><td className="num">{rupees(ledger.debitPaise)}</td><td className="num">{rupees(ledger.creditPaise)}</td><td className="num">{rupees(ledger.balancePaise)}</td><td/></tr></tfoot>
  </table></div>
 </section>}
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
