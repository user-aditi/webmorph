// Additive, project-authored demonstration records: earlier-semester mark sheets (IA 1, Mid-sem, IA 2, End-sem)
// for released results that only stored a total. The parts add up exactly to the recorded total.
// Existing mark sheets are never changed. Local databases only.
import {getDatabase} from "../src/services/database";
import {getServerEnv} from "../src/services/env";
import {splitReleasedTotal} from "../src/domain/exam-plan";
import {assertSeedTarget} from "./seed-target";
const db=getDatabase();
async function main(){
 const env=getServerEnv();
 assertSeedTarget(env.DATABASE_URL);
 const results=await db.studentResult.findMany({where:{status:"released",marks:{not:null},maximum:100,origin:"project_authored"},select:{studentMembershipId:true,offeringId:true,marks:true}});
 let created=0,kept=0;
 for(const r of results){
  const marks=splitReleasedTotal(r.marks!);if(!marks)continue;
  const key={studentMembershipId_offeringId:{studentMembershipId:r.studentMembershipId,offeringId:r.offeringId}};
  if(await db.studentSubjectRecord.findUnique({where:key,select:{offeringId:true}})){kept++;continue;}
  await db.studentSubjectRecord.create({data:{studentMembershipId:r.studentMembershipId,offeringId:r.offeringId,marks,origin:"project_authored"}});created++;
 }
 console.log(`Earlier-semester mark sheets: ${created} created, ${kept} already present.`);
}
main().catch((e:unknown)=>{console.error(e instanceof Error?e.message:"Seed failed; nothing reset.");process.exitCode=1;}).finally(()=>db.$disconnect());
