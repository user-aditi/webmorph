import { requirePortalRole } from "../../../services/portal-session";
export const metadata = {title: "About CampusMorph"};
export default async function DisclosuresPage() {
  await requirePortalRole("student", "/disclosures");
  return <section className="portal-section"><h1>About CampusMorph</h1><p>CampusMorph is a student portal and demonstration application for the WebMorph intent-driven interface engine.</p><p>University and student records are fictional. No real institutional affiliation, approval or private identity is claimed. Source and revision information remains attached to course and policy resources.</p><p>The student portal works through ordinary navigation. The current study planner supports bounded rule-based focus changes; broader AI composition, saved workspaces and the remaining student modules are planned.</p></section>;
}
