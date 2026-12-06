import {z} from "zod";

const text=(max:number,min=1)=>z.string().trim().min(min).max(max).refine(s=>!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),"Unsupported control character");
const id=text(100),revision=z.number().int().positive(),operationId=z.uuid();
export const requestKinds=["transcript","bonafide","leave"] as const;
export const requestLabels={transcript:"Transcript request",bonafide:"Bonafide certificate request",leave:"Leave request"} as const;
export const requestStatuses=["submitted","in_review","needs_information","resolved","rejected","withdrawn"] as const;
export type RequestStatus=typeof requestStatuses[number];
export const requestStatusLabels:Record<RequestStatus,string>={submitted:"Submitted",in_review:"In review",needs_information:"Needs information",resolved:"Resolved",rejected:"Rejected",withdrawn:"Withdrawn"};
export const procedureSlugs={transcript:"transcripts-and-certificates",bonafide:"transcripts-and-certificates",leave:"student-leave"} as const;
export const isoDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value=>{const d=new Date(value+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;},"Enter a real date");
export function rupeesToPaise(value:string){
  if(!/^\d{1,7}(\.\d{1,2})?$/.test(value))throw new Error("Enter rupees with at most two decimal places.");
  const [whole,fraction=""]=value.split("."),amount=Number(whole)*100+Number(fraction.padEnd(2,"0"));
  if(!Number.isSafeInteger(amount)||amount<1||amount>1_000_000_000)throw new Error("Amount is outside the supported range.");
  return amount;
}
export const formatCharge=(paise:number)=>(paise/100).toLocaleString("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2,maximumFractionDigits:2});
const money=z.string().trim().refine(value=>{try{rupeesToPaise(value);return true;}catch{return false;}},"Enter a positive INR amount with at most two decimals.");
export function allowedRequestTransition(from:string,to:string,actor:"student"|"staff"){
  if(actor==="student")return ["submitted","in_review","needs_information"].includes(from)&&to==="withdrawn";
  return from==="submitted"?to==="in_review":from==="in_review"&&["needs_information","resolved","rejected"].includes(to);
}
export const portalActionSchema=z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("offering.create"),operationId,courseId:id,termId:id,cohortId:id,facultyMembershipId:id,studentIds:z.array(id).min(1).max(100).refine(v=>new Set(v).size===v.length)}),
  z.strictObject({action:z.literal("offering.archive"),operationId,id,revision}),
  z.strictObject({action:z.literal("course.update"),operationId,offeringId:id,title:text(160),body:text(4000,10)}),
  z.strictObject({action:z.literal("request.create"),operationId,kind:z.enum(requestKinds),policyRevisionId:id,subject:text(160),details:text(3000,10)}),
  z.strictObject({action:z.literal("request.transition"),operationId,id,revision,status:z.enum(requestStatuses),message:text(2000,10)}),
  z.strictObject({action:z.literal("request.reply"),operationId,id,revision,message:text(2000,10)}),
  z.strictObject({action:z.literal("charge.create"),operationId,studentMembershipId:id,label:text(160),amountRupees:money,dueOn:isoDate}),
  z.strictObject({action:z.literal("charge.reverse"),operationId,id,revision,reason:text(500,10)}),
]);
export type PortalAction=z.infer<typeof portalActionSchema>;
export type WorkGrant={capability:string;departmentId:string|null};
export function canReviewRequest(grants:WorkGrant[],departmentId:string,kind:string){return grants.some(g=>g.capability==="services.review"&&(g.departmentId===null||(g.departmentId===departmentId&&kind==="leave")));}
export function canWorkDepartment(grants:WorkGrant[],capability:string,departmentId:string){return grants.some(g=>g.capability===capability&&(g.departmentId===null||g.departmentId===departmentId));}
