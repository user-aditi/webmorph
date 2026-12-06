import type {Prisma} from "../generated/prisma/client";
import type {UniversityAccess} from "../services/university-access";
import {getDatabase} from "../services/database";
import {HttpError} from "../services/http";
import {currentProcedure} from "./portal-work";
import {requestKinds,requestStatuses} from "../contracts/portal-work";

export type WorkMember=NonNullable<UniversityAccess["active"]>;
function denied():never{throw new HttpError("FORBIDDEN",403);}
export function departmentScope(member:WorkMember,capability:string){
  const grants=member.grants.filter(g=>g.capability===capability);if(!grants.length)denied();
  return grants.some(g=>g.departmentId===null)?{}:{departmentId:{in:grants.flatMap(g=>g.departmentId?[g.departmentId]:[])}};
}
export function serviceScope(member:WorkMember):Prisma.PortalRequestWhereInput{
  if(member.role==="student")return {institutionId:member.institutionId,studentMembershipId:member.id};
  if(member.role!=="staff")denied();
  const scope=departmentScope(member,"services.review");
  return {institutionId:member.institutionId,...scope,...("departmentId" in scope?{kind:"leave"}:{})};
}
export function chargeScope(member:WorkMember):Prisma.PortalChargeWhereInput{
  if(member.role==="student")return {institutionId:member.institutionId,studentMembershipId:member.id};
  if(member.role!=="staff")denied();
  return {institutionId:member.institutionId,...departmentScope(member,"accounts.manage")};
}
const person={user:{select:{name:true}},profile:{select:{universityNumber:true}}} as const;
const offeringInclude={course:{select:{id:true,code:true,title:true,credits:true,departmentId:true}},term:{select:{name:true}},cohort:{select:{name:true}},faculty:{select:person},_count:{select:{enrollments:{where:{student:{status:"active"}}}}}} as const;

export async function listTeaching(member:WorkMember){
  if(!["faculty","student"].includes(member.role))denied();
  return getDatabase().portalOffering.findMany({where:{institutionId:member.institutionId,status:"active",...(member.role==="faculty"?{facultyMembershipId:member.id}:{enrollments:{some:{studentMembershipId:member.id}}})},include:offeringInclude,orderBy:{course:{code:"asc"}},take:100});
}
export async function teachingDetail(member:WorkMember,id:string){
  if(!["faculty","student"].includes(member.role))denied();
  const row=await getDatabase().portalOffering.findFirst({where:{id,institutionId:member.institutionId,status:"active",...(member.role==="faculty"?{facultyMembershipId:member.id}:{enrollments:{some:{studentMembershipId:member.id}}})},include:{...offeringInclude,updates:{orderBy:[{createdAt:"desc"},{id:"desc"}],take:30,select:{id:true,title:true,body:true,createdAt:true}}}});
  if(!row)throw new HttpError("NOT_FOUND",404);
  const roster=member.role==="faculty"?await getDatabase().portalEnrollment.findMany({where:{offeringId:id,institutionId:member.institutionId,student:{status:"active"}},select:{id:true,student:{select:person}},orderBy:{student:{profile:{universityNumber:"asc"}}},take:100}):[];
  return {row,roster};
}
export async function academicDesk(member:WorkMember){
  if(!["staff","admin"].includes(member.role))denied();
  const db=getDatabase(),scope=departmentScope(member,"academic.setup"),institutionId=member.institutionId;
  const [offerings,courses,cohorts,faculty,students,terms]=await Promise.all([
    db.portalOffering.findMany({where:{institutionId,course:scope},include:offeringInclude,orderBy:[{createdAt:"desc"},{id:"desc"}],take:100}),
    db.courseDefinition.findMany({where:{institutionId,status:"active",...scope},select:{id:true,code:true,title:true,departmentId:true,curricula:{select:{regulationId:true}}},orderBy:{code:"asc"},take:500}),
    db.cohort.findMany({where:{institutionId},select:{id:true,name:true,regulationId:true},orderBy:{name:"asc"},take:100}),
    db.membership.findMany({where:{institutionId,role:"faculty",status:"active",profile:scope},select:{id:true,...person,profile:{select:{universityNumber:true,departmentId:true}}},orderBy:{user:{name:"asc"}},take:200}),
    db.membership.findMany({where:{institutionId,role:"student",status:"active"},select:{id:true,...person,profile:{select:{universityNumber:true,cohortId:true,departmentId:true}}},orderBy:{user:{name:"asc"}},take:500}),
    db.academicTerm.findMany({where:{institutionId,status:{in:["active","upcoming"]}},select:{id:true,name:true,status:true},orderBy:[{startsOn:"asc"}],take:20}),
  ]);
  // The candidates shown to a department-scoped operator must not expose unrelated students.
  const cohortIds=new Set(cohorts.filter(c=>courses.some(course=>course.curricula.some(v=>v.regulationId===c.regulationId))).map(c=>c.id));
  return {offerings,courses,cohorts:cohorts.filter(c=>cohortIds.has(c.id)),faculty,students:students.filter(s=>s.profile?.cohortId&&cohortIds.has(s.profile.cohortId)),terms};
}
export async function requestPolicies(member:WorkMember){
  if(member.role!=="student")denied();
  return Promise.all(requestKinds.map(async kind=>({kind,procedure:await currentProcedure(getDatabase(),member.institutionId,kind)})));
}
export async function listRequests(member:WorkMember,status?:string,after?:string){
  const where={...serviceScope(member),...(status&&requestStatuses.includes(status as typeof requestStatuses[number])?{status}:{}),...(after?{id:{lt:after}}:{})};
  const db=getDatabase(),rows=await db.portalRequest.findMany({where,include:{student:{select:person},department:{select:{code:true}},policyRevision:{select:{version:true,policy:{select:{slug:true,title:true}}}}},orderBy:{id:"desc"},take:21});
  const counts=await db.portalRequest.groupBy({where:serviceScope(member),by:["status"],_count:{_all:true}});
  return {items:rows.slice(0,20),next:rows.length>20?rows[19].id:null,counts};
}
export async function requestDetail(member:WorkMember,id:string){
  const row=await getDatabase().portalRequest.findFirst({where:{...serviceScope(member),id},include:{student:{select:person},department:{select:{name:true}},policyRevision:{select:{version:true,policy:{select:{slug:true,title:true}}}},messages:{orderBy:[{createdAt:"desc"},{id:"desc"}],take:50,include:{author:{select:{role:true,user:{select:{name:true}}}}}}}});
  if(!row)throw new HttpError("NOT_FOUND",404);return row;
}
export async function accountsDesk(member:WorkMember,after?:string){
  const db=getDatabase(),where=chargeScope(member);
  const [rows,sum,students]=await Promise.all([
    db.portalCharge.findMany({where:{...where,...(after?{id:{lt:after}}:{})},include:{student:{select:person}},orderBy:{id:"desc"},take:21}),
    db.portalCharge.aggregate({where:{...where,status:"posted"},_sum:{amountPaise:true},_count:{_all:true}}),
    member.role==="staff"?db.membership.findMany({where:{institutionId:member.institutionId,role:"student",status:"active",profile:departmentScope(member,"accounts.manage")},select:{id:true,...person},orderBy:{user:{name:"asc"}},take:500}):[],
  ]);
  return {items:rows.slice(0,20),next:rows.length>20?rows[19].id:null,totalPaise:sum._sum.amountPaise??0,totalCount:sum._count._all,students};
}
export async function recentWork(member:WorkMember){
  if(!["staff","admin"].includes(member.role))denied();
  // Academic administrators see academic setup activity; staff see their own actions.
  const db=getDatabase();
  const academicOfferings=member.role==="admin"?await db.portalOffering.findMany({where:{institutionId:member.institutionId,course:departmentScope(member,"academic.setup")},select:{id:true}}):[];
  const [work,content]=await Promise.all([
    db.portalWorkAudit.findMany({where:{institutionId:member.institutionId,...(member.role==="admin"?{entity:"offering",entityId:{in:academicOfferings.map(o=>o.id)},action:{startsWith:"offering."}}:{actorMembershipId:member.id})},select:{id:true,action:true,entityId:true,createdAt:true},orderBy:[{createdAt:"desc"},{id:"desc"}],take:15}),
    member.role==="staff"?db.contentAudit.findMany({where:{institutionId:member.institutionId,membershipId:member.id},select:{id:true,action:true,entityId:true,createdAt:true},orderBy:[{createdAt:"desc"},{id:"desc"}],take:15}):[],
  ]);
  return [...work,...content.map(c=>({...c,id:"content-"+c.id,action:"content."+c.action}))].sort((a,b)=>b.createdAt.getTime()-a.createdAt.getTime()||b.id.localeCompare(a.id)).slice(0,15);
}
