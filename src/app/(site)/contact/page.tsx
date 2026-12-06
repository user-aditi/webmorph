import { requirePortalRole } from "../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs, PageIntro } from "../../../components/site/page-parts";
import { getUniversityOverview } from "../../../domain/university/public-queries";
import { listOffices } from "../../../domain/university/site-queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contact and office directory" };

export default async function ContactPage() {
  await requirePortalRole("student", "/contact");
  const [offices, overview] = await Promise.all([listOffices(), getUniversityOverview()]);
  return <>
    <Breadcrumbs trail={[{ label: "Contact" }]}/>
    <PageIntro title="Contact and office directory">
      <p>Every office, where to find it and when it is open{overview?.campus ? `, on the ${overview.campus.name} in ${overview.campus.city}` : ""}. Offices answer questions in person; this website does not send messages. For which office handles what, see <Link className="text-link" href="/help">Help</Link>.</p>
    </PageIntro>
    <ul className="card-grid office-list">
      {offices.map((o) => <li key={o.code} id={o.code.toLowerCase()} className="site-card">
        <h2>{o.name}</h2>
        <dl className="admission-facts">
          <div><dt>Where</dt><dd>{o.location}</dd></div>
          <div><dt>Open</dt><dd>{o.hours}</dd></div>
        </dl>
        {o.people.length > 0 && <p className="muted">{o.people.map((p, i) => <span key={p.slug}>{i > 0 && ", "}<span>{p.name}</span> ({p.designation})</span>)}</p>}
      </li>)}
    </ul>
  </>;
}
