import Link from "next/link";
import {requirePortalRole} from "../../../../services/portal-session";
import {getCurrentTerm} from "../../../../domain/portal-queries";
import {ProfileCard} from "../../../../components/portal/profile-card";
import {Icon} from "../../../../components/ui/icon";
export const metadata={title:"My profile"};
const shortcuts=[["/portal/student/results","Results","GPA and semester records","award"],["/portal/student/fees","Fees","Semester ledger and dues","wallet"],["/portal/student/placements","Placements","Resume, skills and applications","briefcase"],["/portal/student/requests","Service requests","Certificates, transcripts, leave","document"]] as const;
export default async function Profile(){
 const access=await requirePortalRole("student","/portal/student/profile");const term=await getCurrentTerm(access.active.institutionId);const p=access.active.profile;
 const initials=access.user.name.split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase();
 const fmt=(d:Date)=>d.toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"UTC"});
 return <><header className="page-heading"><div><p className="eyebrow">Your account</p><h1>Profile</h1><p>Your student identity and academic context, as recorded by the university.</p></div></header>
 <section className="identity" aria-label="Student identity"><div className="identity-avatar" aria-hidden="true">{initials}</div><div><h2>{access.user.name}</h2><p>{p?.cohort?.programme.name??"Student"}{p?.department?` · ${p.department.name}`:""}</p><div className="identity-tags">{p?.universityNumber&&<span className="chip">Roll {p.universityNumber}</span>}{p?.cohort&&<span className="chip">{p.cohort.name}</span>}{term&&<span className="chip">{term.name} · {fmt(term.startsOn)} – {fmt(term.endsOn)}</span>}</div></div></section>
 <div style={{height:26}}/>
 <ProfileCard name={access.user.name} membership={access.active} term={null} heading="Recorded details"/>
 <ul className="shortcut-grid">{shortcuts.map(([href,title,text,icon])=><li key={href}><Link className="link-card" href={href}><span className="link-card-icon"><Icon name={icon}/></span><div><h3>{title}</h3><p>{text}</p></div><span className="link-card-go"><Icon name="arrow"/></span></Link></li>)}</ul>
 <p className="reference-note">Details are read-only here. To correct a record, submit a request to the responsible office.</p></>;
}
