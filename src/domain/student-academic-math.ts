import {z} from "zod";
import {calculateAttendance} from "./attendance-calculator";
export const gradingPolicyVersion="demo-grade-2026-v1";
export const resultRecordSchema=z.strictObject({id:z.string(),offeringId:z.string(),courseCode:z.string(),courseTitle:z.string(),termId:z.string(),termName:z.string(),termStartsOn:z.iso.date(),marks:z.number().int().min(0).max(10000).nullable(),maximum:z.number().int().min(1).max(10000),credits:z.number().int().min(0).max(30),attempt:z.number().int().min(1).max(100),status:z.enum(["released","withheld"]),releasedOn:z.iso.datetime().nullable(),policyVersion:z.string()}).refine(r=>r.marks===null||r.marks<=r.maximum);
export type ResultRecord=z.infer<typeof resultRecordSchema>;
export function gradeFor(marks:number,maximum:number){if(!Number.isInteger(marks)||!Number.isInteger(maximum)||maximum<1||marks<0||marks>maximum)throw new Error("Invalid marks");for(const [threshold,grade,points] of [[90,"O",10],[80,"A+",9],[70,"A",8],[60,"B+",7],[50,"B",6],[40,"C",5],[0,"F",0]] as const)if(marks*100>=threshold*maximum)return {grade,points};throw new Error("Invalid grading band");}
export function exactGpa(points:number,credits:number){if(!Number.isSafeInteger(points)||!Number.isSafeInteger(credits)||points<0||credits<0)throw new Error("Invalid GPA inputs");if(!credits)return null;return Number((2n*BigInt(points)*100n+BigInt(credits))/(2n*BigInt(credits)))/100;}
export function summarizeResults(raw:unknown[],asOf:string){
 const rows=raw.map(r=>resultRecordSchema.parse(r)).map(r=>{const published=r.status==="released"&&r.releasedOn!==null&&r.releasedOn<=asOf&&r.marks!==null&&r.policyVersion===gradingPolicyVersion;const grade=published?gradeFor(r.marks!,r.maximum):null;return {...r,marks:published?r.marks:null,grade:grade?.grade??null,points:grade?.points??null,published};});
 const latest=(items:typeof rows)=>{const map=new Map<string,typeof rows[number]>();for(const row of items){const prior=map.get(row.courseCode);if(!prior||row.attempt>prior.attempt||(row.attempt===prior.attempt&&row.termStartsOn>prior.termStartsOn))map.set(row.courseCode,row);}return [...map.values()];};
 const sum=(items:typeof rows)=>{const chosen=latest(items),pending=chosen.filter(r=>!r.published).length,credits=chosen.filter(r=>r.published).reduce((a,r)=>a+r.credits,0),points=chosen.filter(r=>r.published).reduce((a,r)=>a+r.credits*r.points!,0);return {credits,points,pending,gpa:pending?null:exactGpa(points,credits),knownBacklogs:chosen.filter(r=>r.published&&r.points===0).length,subjects:chosen.length};};
 const total=sum(rows),terms=[...new Set(rows.map(r=>r.termId))].map(id=>{const items=rows.filter(r=>r.termId===id);return {id,name:items[0].termName,startsOn:items[0].termStartsOn,...sum(items),rows:latest(items)};}).sort((a,b)=>a.startsOn.localeCompare(b.startsOn));
 return {rows,terms,...total,backlogs:total.pending||!total.subjects?null:total.knownBacklogs};
}
export type ResultsSummary=ReturnType<typeof summarizeResults>;
const sessionSchema=z.strictObject({id:z.string(),startsAt:z.iso.datetime(),status:z.enum(["finalized","scheduled","cancelled"]),mark:z.enum(["present","absent","excused"]).nullable(),policyVersion:z.number().int()});
export type AttendanceSession=z.infer<typeof sessionSchema>;
export function summarizeAttendance(raw:unknown[],asOf:string){
 const sessions=raw.map(s=>sessionSchema.parse(s)),past=sessions.filter(s=>s.startsAt<=asOf&&s.status==="finalized"),future=sessions.filter(s=>s.startsAt>asOf&&s.status==="scheduled");
 const attended=past.filter(s=>s.mark==="present").length,absent=past.filter(s=>s.mark==="absent").length,excused=past.filter(s=>s.mark==="excused").length,unrecorded=past.filter(s=>s.mark===null).length;
 const held=attended+absent+unrecorded,unsupported=past.some(s=>s.policyVersion!==2),complete=!unrecorded&&!unsupported&&held>0;
 return {attended,absent,held,excused,unrecorded,unsupported,complete,futureClasses:future.length,cancelled:sessions.filter(s=>s.status==="cancelled").length,pendingFinalization:sessions.filter(s=>s.startsAt<=asOf&&s.status==="scheduled").length,currentPercent:complete?attended*100/held:null,recovery:complete?calculateAttendance({attended,held,targetBasisPoints:7500,futureClasses:future.length}):null};
}
export function simulateAttendance(stats:ReturnType<typeof summarizeAttendance>,targetBasisPoints:number,missed:number){if(!stats.complete)return null;if(!Number.isInteger(missed)||missed<0||missed>stats.futureClasses)throw new Error("Choose missed classes within the remaining scheduled classes.");const after=calculateAttendance({attended:stats.attended,held:stats.held+missed,targetBasisPoints,futureClasses:stats.futureClasses-missed});return {...after,afterMissingPercent:stats.attended*100/(stats.held+missed)};}
export const placementCompanies=[
 {id:"nivara",name:"Nivara Labs",role:"Software engineering intern",skills:"TypeScript, SQL, testing",minimumGpaHundredths:700,programmes:["BTECH-CSE","BTECH-ECE"],maximumBacklogs:0},
 {id:"juniper",name:"Juniper Analytics",role:"Data analyst intern",skills:"Python, SQL, statistics",minimumGpaHundredths:900,programmes:["BTECH-CSE","BBA"],maximumBacklogs:0},
 {id:"northstar",name:"Northstar Systems",role:"Graduate software engineer",skills:"Java, data structures, APIs",minimumGpaHundredths:850,programmes:["BTECH-CSE"],maximumBacklogs:0},
] as const;
export function evaluateEligibility(requirements:{minimumGpaHundredths:number;programmes:readonly string[];maximumBacklogs:number},programme:string|null,results:Pick<ResultsSummary,"credits"|"points"|"pending"|"subjects"|"knownBacklogs"|"backlogs">){
 const academicKnown=results.subjects>0&&results.credits>0&&results.pending===0;
 const checks=[{criterion:"Programme",status:programme?requirements.programmes.includes(programme)?"pass":"fail":"unknown",detail:programme??"Programme is unavailable"},
 {criterion:"Recorded CGPA",status:!academicKnown?"unknown":results.points*100>=requirements.minimumGpaHundredths*results.credits?"pass":"fail",detail:`Requires at least ${(requirements.minimumGpaHundredths/100).toFixed(2)}; based on released sample results`},
 {criterion:"Backlogs",status:results.knownBacklogs>requirements.maximumBacklogs?"fail":results.backlogs===null?"unknown":"pass",detail:results.backlogs===null?"Some results are unavailable or pending release":`${results.backlogs} recorded; maximum ${requirements.maximumBacklogs}`}];
 return {status:checks.some(c=>c.status==="fail")?"Not eligible":checks.some(c=>c.status==="unknown")?"Cannot determine":"Eligible",checks};
}
