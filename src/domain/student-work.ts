import {getDatabase} from "../services/database";
import {HttpError} from "../services/http";
import type {UniversityAccess} from "../services/university-access";
import type {Prisma} from "../generated/prisma/client";
import {studentWorkSchema} from "../contracts/student-work";
export type StudentAccess=UniversityAccess & {active:NonNullable<UniversityAccess["active"]>};
export async function studentTransaction<T>(access:UniversityAccess,work:(tx:Prisma.TransactionClient,memberId:string)=>Promise<T>){
 if(!access.active||access.active.role!=="student")throw new HttpError("FORBIDDEN",403);
 return getDatabase().$transaction(async tx=>{
  const session=await tx.session.findFirst({where:{id:access.session.id,userId:access.user.id,accessRevision:access.session.accessRevision,expiresAt:{gt:new Date()}}});
  if(!session)throw new HttpError("UNAUTHENTICATED",401);
  const students=await tx.membership.findMany({where:{userId:access.user.id,status:"active",role:"student"},select:{id:true,institutionId:true},take:50});
  const member=students.find(m=>m.id===session.activeMembershipId)??(students.length===1?students[0]:null);
  if(!member||member.id!==access.active!.id||member.institutionId!==access.active!.institutionId)throw new HttpError("FORBIDDEN",403);
  return work(tx,member.id);
 },{isolationLevel:"Serializable"});
}
export async function executeStudentWork(access:UniversityAccess,raw:unknown){
 const input=studentWorkSchema.parse(raw);
 return studentTransaction(access,async(tx,member)=>{
  if(input.action==="skills.save"){
   if(input.revision===0)return tx.studentCareerProfile.create({data:{studentMembershipId:member,skills:input.skills}});
   const changed=await tx.studentCareerProfile.updateMany({where:{studentMembershipId:member,revision:input.revision},data:{skills:input.skills,revision:{increment:1}}});
   if(changed.count!==1)throw new HttpError("VERSION_CONFLICT",409);return {saved:true};
  }
  if(input.action==="application.create"){
   const prior=await tx.studentCareerApplication.findUnique({where:{studentMembershipId_creationKey:{studentMembershipId:member,creationKey:input.creationKey}}});
   if(prior){if(prior.company!==input.company||prior.role!==input.role||prior.appliedOn!==input.appliedOn||prior.status!==input.status)throw new HttpError("VERSION_CONFLICT",409);return prior;}
   return tx.studentCareerApplication.create({data:{studentMembershipId:member,creationKey:input.creationKey,company:input.company,role:input.role,appliedOn:input.appliedOn,status:input.status}});
  }
  const owned=await tx.studentCareerApplication.findFirst({where:{id:input.id,studentMembershipId:member}});if(!owned)throw new HttpError("NOT_FOUND",404);
  const changed=await tx.studentCareerApplication.updateMany({where:{id:owned.id,studentMembershipId:member,revision:input.revision},data:{status:input.status,notes:input.notes,revision:{increment:1}}});
  if(changed.count!==1)throw new HttpError("VERSION_CONFLICT",409);return {saved:true};
 });
}
export const fileMetadata={id:true,filename:true,mime:true,size:true,revision:true,updatedAt:true,kind:true,recordKey:true} as const;
export async function careerData(member:string){const db=getDatabase();const [profile,applications,resume]=await Promise.all([db.studentCareerProfile.findUnique({where:{studentMembershipId:member}}),db.studentCareerApplication.findMany({where:{studentMembershipId:member},orderBy:{createdAt:"desc"},take:100}),db.studentFile.findUnique({where:{studentMembershipId_kind_recordKey:{studentMembershipId:member,kind:"resume",recordKey:"profile"}},select:fileMetadata})]);return {profile,applications,resume};}
