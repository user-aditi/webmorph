import {createHash} from "node:crypto";
import type {Prisma} from "../generated/prisma/client";
import {getDatabase} from "../services/database";
import {HttpError} from "../services/http";
import type {UniversityAccess} from "../services/university-access";
import {allowedRequestTransition,canReviewRequest,canWorkDepartment,procedureSlugs,rupeesToPaise,type PortalAction} from "../contracts/portal-work";
import { academicToday } from "../services/clock";

type Tx=Prisma.TransactionClient;
type Actor=Prisma.MembershipGetPayload<{include:{grants:true;profile:true}}>;
function fail(code="FORBIDDEN",status=403):never{throw new HttpError(code,status);}
const today=()=>academicToday();
const digest=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const updated=(count:number)=>{if(count!==1)fail("CONFLICT",409);};

export async function currentProcedure(tx:Tx,institutionId:string,kind:keyof typeof procedureSlugs){
  return tx.policyRevision.findFirst({where:{policy:{institutionId,slug:procedureSlugs[kind],status:"published"},status:"published",effectiveFrom:{lte:new Date(today()+"T00:00:00Z")}},orderBy:[{effectiveFrom:"desc"},{version:"desc"}],select:{id:true,version:true,policy:{select:{title:true,slug:true}}}});
}
function academic(actor:Actor,departmentId:string){if(!["staff","admin"].includes(actor.role)||!canWorkDepartment(actor.grants,"academic.setup",departmentId))fail();}
function accounts(actor:Actor,departmentId:string){if(actor.role!=="staff"||!canWorkDepartment(actor.grants,"accounts.manage",departmentId))fail();}

/** Prepare authorization and a write closure separately so a successful operation can be replayed safely. */
async function prepare(tx:Tx,actor:Actor,input:PortalAction){
  const institutionId=actor.institutionId;
  switch(input.action){
    case "offering.create": {
      const [course,term,cohort,faculty,students]=await Promise.all([
        tx.courseDefinition.findFirst({where:{id:input.courseId,institutionId,status:"active"}}),
        tx.academicTerm.findFirst({where:{id:input.termId,institutionId,status:{in:["active","upcoming"]}}}),
        tx.cohort.findFirst({where:{id:input.cohortId,institutionId},include:{programme:true}}),
        tx.membership.findFirst({where:{id:input.facultyMembershipId,institutionId,role:"faculty",status:"active"},include:{profile:true}}),
        tx.membership.findMany({where:{id:{in:input.studentIds},institutionId,role:"student",status:"active"},include:{profile:true}}),
      ]);
      if(!course)fail("NOT_FOUND",404);academic(actor,course.departmentId);
      if(!term||!cohort||!faculty||faculty.profile?.departmentId!==course.departmentId||students.length!==input.studentIds.length||students.some(s=>s.profile?.cohortId!==cohort.id))fail("INVALID_RELATIONSHIP",422);
      if(!cohort.regulationId||!await tx.curriculumCourse.findFirst({where:{institutionId,regulationId:cohort.regulationId,courseId:course.id}}))fail("INVALID_RELATIONSHIP",422);
      return async()=>{
        const row=await tx.portalOffering.create({data:{institutionId,courseId:course.id,termId:term.id,cohortId:cohort.id,facultyMembershipId:faculty.id,enrollments:{create:input.studentIds.map(studentMembershipId=>({studentMembershipId}))}}});
        return {entity:"offering",id:row.id};
      };
    }
    case "offering.archive": {
      const row=await tx.portalOffering.findFirst({where:{id:input.id,institutionId},include:{course:true}});if(!row)fail("NOT_FOUND",404);academic(actor,row.course.departmentId);
      return async()=>{updated((await tx.portalOffering.updateMany({where:{id:row.id,institutionId,status:"active",revision:input.revision},data:{status:"archived",revision:{increment:1}}})).count);return {entity:"offering",id:row.id};};
    }
    case "course.update": {
      if(actor.role!=="faculty")fail();
      const row=await tx.portalOffering.findFirst({where:{id:input.offeringId,institutionId,facultyMembershipId:actor.id,status:"active"}});if(!row)fail("NOT_FOUND",404);
      return async()=>{const record=await tx.portalCourseUpdate.create({data:{institutionId,offeringId:row.id,authorMembershipId:actor.id,title:input.title,body:input.body}});return {entity:"course_update",id:record.id};};
    }
    case "request.create": {
      if(actor.role!=="student"||!actor.profile?.departmentId)fail();
      return async()=>{
        const procedure=await currentProcedure(tx,institutionId,input.kind);
        if(!procedure||procedure.id!==input.policyRevisionId)fail("PROCEDURE_CHANGED",409);
        const row=await tx.portalRequest.create({data:{institutionId,studentMembershipId:actor.id,departmentId:actor.profile!.departmentId!,policyRevisionId:procedure.id,kind:input.kind,subject:input.subject,details:input.details}});return {entity:"request",id:row.id};
      };
    }
    case "request.transition":
    case "request.reply": {
      const row=await tx.portalRequest.findFirst({where:{id:input.id,institutionId}});if(!row)fail("NOT_FOUND",404);
      const own=actor.role==="student"&&row.studentMembershipId===actor.id;
      const reviewer=actor.role==="staff"&&canReviewRequest(actor.grants,row.departmentId,row.kind);
      if(!own&&!reviewer)fail("NOT_FOUND",404);
      if(input.action==="request.reply"&&!own)fail();
      return async()=>{
        const status=input.action==="request.reply"?"submitted":input.status;
        if(input.action==="request.reply"?row.status!=="needs_information":!allowedRequestTransition(row.status,status,own?"student":"staff"))fail("INVALID_TRANSITION",409);
        updated((await tx.portalRequest.updateMany({where:{id:row.id,institutionId,revision:input.revision,status:row.status},data:{status,revision:{increment:1}}})).count);
        await tx.portalRequestMessage.create({data:{institutionId,requestId:row.id,authorMembershipId:actor.id,body:input.message,status}});
        return {entity:"request",id:row.id};
      };
    }
    case "charge.create": {
      const student=await tx.membership.findFirst({where:{id:input.studentMembershipId,institutionId,role:"student",status:"active"},include:{profile:true}});if(!student?.profile?.departmentId)fail("NOT_FOUND",404);
      accounts(actor,student.profile.departmentId);
      return async()=>{const row=await tx.portalCharge.create({data:{institutionId,studentMembershipId:student.id,departmentId:student.profile!.departmentId!,label:input.label,amountPaise:rupeesToPaise(input.amountRupees),dueOn:new Date(input.dueOn+"T00:00:00Z")}});return {entity:"charge",id:row.id};};
    }
    case "charge.reverse": {
      const row=await tx.portalCharge.findFirst({where:{id:input.id,institutionId}});if(!row)fail("NOT_FOUND",404);accounts(actor,row.departmentId);
      return async()=>{updated((await tx.portalCharge.updateMany({where:{id:row.id,institutionId,status:"posted",revision:input.revision},data:{status:"reversed",reversedAt:new Date(),reversalReason:input.reason,revision:{increment:1}}})).count);return {entity:"charge",id:row.id};};
    }
  }
}

/** Current authorization, domain change and idempotency audit commit atomically. No prompt/private text is logged. */
export async function executePortalAction(access:UniversityAccess,input:PortalAction){
  if(!access.active)fail();
  return getDatabase().$transaction(async tx=>{
    const session=await tx.session.findFirst({where:{id:access.session.id,userId:access.user.id,accessRevision:access.session.accessRevision,expiresAt:{gt:new Date()}}});
    if(!session)fail("UNAUTHENTICATED",401);
    const actor=await tx.membership.findFirst({where:{id:access.active!.id,userId:access.user.id,status:"active"},include:{grants:true,profile:true}});
    if(!actor||actor.institutionId!==access.active!.institutionId)fail();
    if(actor.role === "student") {
      // Match runtime student selection even when an old session selected a retired role.
      const students = await tx.membership.findMany({where:{userId:actor.userId,status:"active",role:"student"},select:{id:true},take:50});
      const selected = students.find(m => m.id === session.activeMembershipId) ?? (students.length === 1 ? students[0] : null);
      if(selected?.id !== actor.id) fail();
    } else if(session.activeMembershipId?session.activeMembershipId!==actor.id:await tx.membership.count({where:{userId:actor.userId,status:"active"}})!==1)fail();
    const work=await prepare(tx,actor,input),inputHash=digest(input);
    const previous=await tx.portalWorkAudit.findUnique({where:{operationId:input.operationId}});
    if(previous){if(previous.actorMembershipId!==actor.id||previous.actorUserId!==actor.userId||previous.inputHash!==inputHash)fail("CONFLICT",409);return {id:previous.entityId,entity:previous.entity,replayed:true};}
    const result=await work();
    await tx.portalWorkAudit.create({data:{institutionId:actor.institutionId,actorUserId:actor.userId,actorMembershipId:actor.id,operationId:input.operationId,inputHash,action:input.action,entity:result.entity,entityId:result.id}});
    return {...result,replayed:false};
  },{isolationLevel:"Serializable",timeout:15_000});
}
