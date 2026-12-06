import {describe,expect,it} from "vitest";
import {buildLedger,semesterSummary} from "../src/domain/fee-ledger";
const line=(id:string,termId:string,amount:number,paid:number,dueOn:string,paidOn:string|null=null)=>({id,termId,termName:termId.toUpperCase(),head:id,amountPaise:amount,paidPaise:paid,dueOn,paidOn,reference:paid?`R-${id}`:null});
describe("buildLedger",()=>{
 it("orders terms, dates and same-day debit before credit, with a running balance",()=>{
  const l=buildLedger([line("tuition","t2",1000,400,"2026-08-01","2026-08-01"),line("exam","t1",200,200,"2026-01-10","2026-01-05")],[],["t1","t2"]);
  expect(l.groups.map(g=>g.key)).toEqual(["T1","T2"]);
  expect(l.groups.flatMap(g=>g.entries.map(e=>[e.debitPaise,e.creditPaise,e.balancePaise]))).toEqual([[200,0,200],[0,200,0],[1000,0,1000],[0,400,600]]);
  expect(l.balancePaise).toBe(600);
  expect(l.nextDue).toBe("2026-08-01");
  expect(l.groups[1]).toMatchObject({debitPaise:1000,creditPaise:400,closingPaise:600});
 });
 it("posts other charges and their reversals after term fees",()=>{
  const l=buildLedger([line("hostel","t1",500,500,"2026-07-01","2026-07-01")],[
   {id:"c1",label:"Library fine",amountPaise:50,dueOn:new Date("2026-09-10"),createdAt:new Date("2026-09-01"),status:"posted",reversedAt:null},
   {id:"c2",label:"Lab breakage",amountPaise:80,dueOn:new Date("2026-09-20"),createdAt:new Date("2026-09-02"),status:"reversed",reversedAt:new Date("2026-09-05")},
  ],["t1"]);
  expect(l.groups.map(g=>g.key)).toEqual(["T1","Other charges"]);
  expect(l.groups[1].entries.map(e=>e.balancePaise)).toEqual([50,130,50]);
  expect(l.nextDue).toBe("2026-09-10");
 });
});
describe("semesterSummary",()=>{
 it("lists the current term first, then earlier terms newest first, with per-term status",()=>{
  const l=buildLedger([line("a","t1",100,100,"2025-08-01","2025-08-01"),line("b","t2",200,200,"2026-01-10","2026-01-10"),line("c","t3",300,100,"2026-12-15","2026-08-01")],[
   {id:"x",label:"Fine",amountPaise:50,dueOn:new Date("2026-09-10"),createdAt:new Date("2026-09-01"),status:"posted",reversedAt:null}],["t1","t2","t3"]);
  const s=semesterSummary(l,"T3","2026-12-05");
  expect(s.map(r=>r.key)).toEqual(["T3","T2","T1","Other charges"]);
  expect(s[0]).toMatchObject({current:true,chargedPaise:300,paidPaise:100,balancePaise:200,status:"due",dueBy:"2026-12-15"});
  expect(s[1]).toMatchObject({status:"paid",balancePaise:0});
  expect(s[3]).toMatchObject({status:"overdue",dueBy:"2026-09-10"});
 });
});
