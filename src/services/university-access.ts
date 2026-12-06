import { createHash } from "node:crypto";
import { getAuth } from "./auth";
import { getDatabase } from "./database";
import { HttpError } from "./http";
import { hasCapability,type UniversityRole,type UniversityCapability } from "../contracts/access";

const membershipInclude={institution:true,grants:true,profile:{include:{department:true,cohort:{include:{programme:true}}}}} as const;
export async function readUniversityAccess(headers:Headers) {
  const identity=await getAuth().api.getSession({headers});
  if(!identity)throw new HttpError("UNAUTHENTICATED",401);
  const db=getDatabase();
  const session=await db.session.findFirst({where:{id:identity.session.id,userId:identity.user.id,expiresAt:{gt:new Date()}},select:{id:true,activeMembershipId:true,accessRevision:true}});
  if(!session)throw new HttpError("UNAUTHENTICATED",401);
  const memberships=await db.membership.findMany({where:{userId:identity.user.id,status:"active",role:"student"},include:membershipInclude,orderBy:[{institutionId:"asc"},{role:"asc"}],take:50});
  const active=memberships.find(m=>m.id===session.activeMembershipId) ?? (memberships.length===1 ? memberships[0]:null);
  const fingerprint=createHash("sha256").update(JSON.stringify({user:identity.user.id,session:session.id,revision:session.accessRevision,active:active?.id ?? null,
    memberships:memberships.map(m=>({id:m.id,revision:m.revision,role:m.role,grants:m.grants.map(g=>[g.capability,g.departmentId]).sort()}))})).digest("hex");
  return {user:{id:identity.user.id,name:identity.user.name},session,memberships,active,fingerprint};
}
export type UniversityAccess=Awaited<ReturnType<typeof readUniversityAccess>>;
export function accessSummary(access:UniversityAccess) {
  const summarize=(m:UniversityAccess["memberships"][number])=>({id:m.id,role:m.role,institution:{id:m.institutionId,name:m.institution.name},
    profile:m.profile ? {universityNumber:m.profile.universityNumber,title:m.profile.title,department:m.profile.department?.name ?? null,cohort:m.profile.cohort?.name ?? null,programme:m.profile.cohort?.programme.name ?? null}:null,
    grants:m.grants.map(g=>({capability:g.capability,departmentId:g.departmentId}))});
  return {user:access.user,memberships:access.memberships.map(summarize),active:access.active ? summarize(access.active):null,fingerprint:access.fingerprint};
}
export async function requireUniversityRole(headers:Headers,role:UniversityRole) {
  const access=await readUniversityAccess(headers);
  if(role!=="student" || !access.active || access.active.role!==role)throw new HttpError("FORBIDDEN",403);
  return access;
}
export function requireCapability(access:UniversityAccess,capability:UniversityCapability,departmentId?:string) {
  if(!access.active || !hasCapability(access.active.grants,capability,departmentId))throw new HttpError("FORBIDDEN",403);
  return access.active;
}
export async function switchMembership(headers:Headers,membershipId:string) {
  const access=await readUniversityAccess(headers),db=getDatabase();
  // Recheck the relationship in the transaction; a foreign or revoked membership is never selectable.
  await db.$transaction(async tx=>{
    const membership=await tx.membership.findFirst({where:{id:membershipId,userId:access.user.id,status:"active",role:"student"}});
    if(!membership)throw new HttpError("NOT_FOUND",404);
    const changed=await tx.session.updateMany({where:{id:access.session.id,userId:access.user.id,expiresAt:{gt:new Date()}},data:{activeMembershipId:membership.id,accessRevision:{increment:1}}});
    if(!changed.count)throw new HttpError("UNAUTHENTICATED",401);
    await tx.accessAudit.create({data:{actorId:access.user.id,membershipId:membership.id,action:"membership.selected",detail:{role:membership.role}}});
  });
  return accessSummary(await readUniversityAccess(headers));
}

