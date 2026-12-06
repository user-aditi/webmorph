import Link from "next/link";
import {requirePortalRole} from "../../../../services/portal-session";
import {careerData} from "../../../../domain/student-work";
import {CareerWorkspace} from "../../../../components/student/career-workspace";
import {readStudentEligibility} from "../../../../domain/student-academics";
import {morphHref} from "../../../../morph/slots";
import { academicToday } from "../../../../services/clock";
export const metadata={title:"Placements"};
export default async function Placements(){
 const {active}=await requirePortalRole("student","/portal/student/placements"),[data,eligibility]=await Promise.all([careerData(active.id),readStudentEligibility(active)]);
 return <><header className="page-heading"><div><h1>Placements</h1></div><div className="actions"><Link className="secondary-button" href={morphHref("Am I ready for placements? Show eligibility and skill gaps")}>Check my readiness</Link></div></header>
 <CareerWorkspace companies={eligibility.companies} profile={data.profile?{skills:data.profile.skills,revision:data.profile.revision}:null} resume={data.resume?{id:data.resume.id,filename:data.resume.filename,size:data.resume.size,revision:data.resume.revision}:null} applications={data.applications.map(a=>({id:a.id,company:a.company,role:a.role,status:a.status,appliedOn:a.appliedOn,notes:a.notes,revision:a.revision}))} today={academicToday()}/></>;
}
