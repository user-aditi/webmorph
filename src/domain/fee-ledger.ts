// Builds a chronological student fee ledger (debits, credits, running balance) from fee lines and charges.
export type FeeLineInput={id:string;termId:string;termName:string;head:string;amountPaise:number;paidPaise:number;dueOn:string;paidOn:string|null;reference:string|null};
export type ChargeInput={id:string;label:string;amountPaise:number;dueOn:Date;createdAt:Date;status:string;reversedAt:Date|null};
export type LedgerEntry={id:string;date:string;group:string;particulars:string;note?:string;reference?:string|null;debitPaise:number;creditPaise:number;balancePaise:number;open?:boolean};
export type LedgerGroup={key:string;title:string;entries:LedgerEntry[];debitPaise:number;creditPaise:number;closingPaise:number};
const iso=(d:Date)=>d.toISOString().slice(0,10);
export function buildLedger(lines:FeeLineInput[],charges:ChargeInput[],termOrder:string[]=[]){
 type Raw=Omit<LedgerEntry,"balancePaise">&{order:number;rank:number};
 const raw:Raw[]=[];
 const rank=(termId:string)=>{const i=termOrder.indexOf(termId);return i<0?termOrder.length:i;};
 for(const l of lines){
  // A charge is raised no later than its first payment, so an early payment never precedes its charge.
  raw.push({id:`${l.id}:dr`,date:l.paidOn&&l.paidOn<l.dueOn?l.paidOn:l.dueOn,group:l.termName,particulars:`${l.head} fee`,note:l.paidPaise>=l.amountPaise?undefined:`Due by ${l.dueOn}`,debitPaise:l.amountPaise,creditPaise:0,open:l.paidPaise<l.amountPaise,order:0,rank:rank(l.termId)});
  if(l.paidPaise>0)raw.push({id:`${l.id}:cr`,date:l.paidOn??l.dueOn,group:l.termName,particulars:`Payment received · ${l.head} fee`,reference:l.reference,debitPaise:0,creditPaise:l.paidPaise,order:1,rank:rank(l.termId)});
 }
 for(const c of charges){
  raw.push({id:`${c.id}:dr`,date:iso(c.createdAt),group:"Other charges",particulars:c.label,note:c.status==="posted"?`Due by ${iso(c.dueOn)}`:undefined,debitPaise:c.amountPaise,creditPaise:0,open:c.status==="posted",order:0,rank:termOrder.length+1});
  if(c.reversedAt)raw.push({id:`${c.id}:rev`,date:iso(c.reversedAt),group:"Other charges",particulars:`Reversed · ${c.label}`,debitPaise:0,creditPaise:c.amountPaise,order:1,rank:termOrder.length+1});
 }
 // Terms in their given order (oldest first), then by date, debit before credit on the same day.
 raw.sort((a,b)=>a.rank-b.rank||a.date.localeCompare(b.date)||a.order-b.order||a.id.localeCompare(b.id));
 let balance=0;const groups:LedgerGroup[]=[];
 for(const r of raw){
  const e:Omit<LedgerEntry,"balancePaise">={id:r.id,date:r.date,group:r.group,particulars:r.particulars,note:r.note,reference:r.reference,debitPaise:r.debitPaise,creditPaise:r.creditPaise,open:r.open};
  balance+=e.debitPaise-e.creditPaise;
  let g=groups.at(-1);if(!g||g.key!==e.group){g={key:e.group,title:e.group,entries:[],debitPaise:0,creditPaise:0,closingPaise:0};groups.push(g);}
  g.entries.push({...e,balancePaise:balance});g.debitPaise+=e.debitPaise;g.creditPaise+=e.creditPaise;g.closingPaise=balance;
 }
 const debit=groups.reduce((t,g)=>t+g.debitPaise,0),credit=groups.reduce((t,g)=>t+g.creditPaise,0);
 const nextDue=raw.filter(e=>e.open&&e.note).map(e=>e.note!.slice(7)).sort()[0]??null;
 return {groups,debitPaise:debit,creditPaise:credit,balancePaise:debit-credit,nextDue};
}

export type SemesterSummary={key:string;title:string;current:boolean;chargedPaise:number;paidPaise:number;balancePaise:number;status:"paid"|"due"|"overdue"|"credit";dueBy:string|null};
/** One row per semester (and other charges): the current term first, then earlier terms newest first. */
export function semesterSummary(ledger:{groups:LedgerGroup[]},currentKey:string|null,today:string):SemesterSummary[]{
 const rows=ledger.groups.map(g=>{
  const balance=g.debitPaise-g.creditPaise;
  const dueBy=g.entries.filter(e=>e.open&&e.note?.startsWith("Due by ")).map(e=>e.note!.slice(7)).sort()[0]??null;
  const status:SemesterSummary["status"]=balance<0?"credit":balance===0?"paid":dueBy&&dueBy<today?"overdue":"due";
  return {key:g.key,title:g.title,current:g.key===currentKey,chargedPaise:g.debitPaise,paidPaise:g.creditPaise,balancePaise:balance,status,dueBy};
 });
 const terms=rows.filter(r=>r.key!=="Other charges"),other=rows.filter(r=>r.key==="Other charges");
 return [...terms.filter(r=>r.current),...terms.filter(r=>!r.current).reverse(),...other];
}
