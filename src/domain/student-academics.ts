import {cache} from "react";
import {getDatabase} from "../services/database";
import {HttpError} from "../services/http";
import type {WorkMember} from "./portal-work-queries";
import {summarizeAttendance,summarizeResults,evaluateEligibility,placementCompanies} from "./student-academic-math";
import { academicNow } from "../services/clock";
export function studentOfferingScope(member:WorkMember){if(member.role!=="student"||member.status!=="active")throw new HttpError("FORBIDDEN",403);return {institutionId:member.institutionId,status:"active",term:{status:"active" as const},enrollments:{some:{studentMembershipId:member.id,student:{status:"active" as const,role:"student" as const}}}};}
export const readStudentAttendance=cache(async(member:WorkMember)=>{
 const now=academicNow().toISOString(),db=getDatabase();const rows=await db.portalOffering.findMany({where:studentOfferingScope(member),include:{course:{select:{code:true,title:true}},classSessions:{include:{marks:{where:{studentMembershipId:member.id},select:{status:true}}},orderBy:{startsAt:"desc"},take:1001}},orderBy:{course:{code:"asc"}},take:100});
 return rows.map(row=>{if(row.classSessions.length>1000)throw new HttpError("DATA_UNAVAILABLE",503);const sessions=row.classSessions.map(s=>({id:s.id,startsAt:s.startsAt.toISOString(),status:s.status,mark:s.marks[0]?.status??null,policyVersion:s.policyVersion}));const stats=summarizeAttendance(sessions,now);return {offeringId:row.id,courseCode:row.course.code,courseTitle:row.course.title,...stats,history:sessions.filter(s=>s.startsAt<=now).slice(0,30),upcoming:row.classSessions.filter(s=>s.startsAt.toISOString()>now&&s.status==="scheduled").sort((a,b)=>a.startsAt.getTime()-b.startsAt.getTime()).slice(0,6).map(s=>({id:s.id,startsAt:s.startsAt.toISOString(),room:s.room}))};});
});
export type StudentAttendance=Awaited<ReturnType<typeof readStudentAttendance>>;
export const readStudentResults=cache(async(member:WorkMember)=>{
 studentOfferingScope(member);const rows=await getDatabase().studentResult.findMany({where:{studentMembershipId:member.id,student:{status:"active",role:"student"},offering:{institutionId:member.institutionId,enrollments:{some:{studentMembershipId:member.id,institutionId:member.institutionId}}}},include:{offering:{include:{course:{select:{code:true,title:true}},term:{select:{id:true,name:true,startsOn:true}}}}},orderBy:[{attempt:"asc"},{id:"asc"}],take:1001});if(rows.length>1000)throw new HttpError("DATA_UNAVAILABLE",503);
 return summarizeResults(rows.map(r=>({id:r.id,offeringId:r.offeringId,courseCode:r.offering.course.code,courseTitle:r.offering.course.title,termId:r.offering.term.id,termName:r.offering.term.name,termStartsOn:r.offering.term.startsOn.toISOString().slice(0,10),marks:r.marks,maximum:r.maximum,credits:r.credits,attempt:r.attempt,status:r.status,releasedOn:r.releasedOn?.toISOString()??null,policyVersion:r.policyVersion})),academicNow().toISOString());
});
export async function readStudentEligibility(member:WorkMember){const results=await readStudentResults(member);const programme=member.profile?.cohort?.programme.code??null;return {results,companies:placementCompanies.map(c=>({...c,...evaluateEligibility(c,programme,results)}))};}
