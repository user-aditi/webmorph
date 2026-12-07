import Link from "next/link";
import { requirePortalRole } from "../../../services/portal-session";
export const metadata = { title: "About CampusMorph" };
export default async function DisclosuresPage() {
  await requirePortalRole("student", "/disclosures");
  return <>
    <header className="page-heading"><div><p className="eyebrow">About this demo</p><h1>About CampusMorph</h1></div></header>
    <div className="statement-grid three">
      <section className="statement"><h2>What this is</h2><p>A student portal that demonstrates WebMorph, an interface engine that composes a view around what you are trying to do.</p></section>
      <section className="statement"><h2>Fictional records</h2><p>The university and every student record are fictional. No real institutional affiliation, approval or private identity is claimed. Course and policy pages keep their source and revision.</p></section>
      <section className="statement"><h2>What works now</h2><p>Every page works through ordinary navigation. Requests are read by rules first and a bounded model second; deterministic code builds the view, checks permissions and does the arithmetic. Nothing is paid, sent or submitted to a real office. <Link className="text-link" href="/portal/student/morph/evaluation">How well it understands</Link></p></section>
    </div>
  </>;
}
