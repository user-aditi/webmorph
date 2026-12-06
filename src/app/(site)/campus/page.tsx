import { requirePortalRole } from "../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs, PageIntro } from "../../../components/site/page-parts";
import { getUniversityOverview } from "../../../domain/university/public-queries";
import { facilityKindLabels, listFacilities } from "../../../domain/university/site-queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Campus and facilities", description: "Library, computing, residence halls, dining, health, sport and transport." };

export default async function CampusPage() {
  await requirePortalRole("student", "/campus");
  const [facilities, overview] = await Promise.all([listFacilities(), getUniversityOverview()]);
  const kinds = (Object.keys(facilityKindLabels) as (keyof typeof facilityKindLabels)[]).map((kind) => ({ kind, list: facilities.filter((f) => f.kind === kind) })).filter((g) => g.list.length);
  return <>
    <Breadcrumbs trail={[{ label: "Campus" }]}/>
    <PageIntro kicker={overview?.campus ? `${overview.campus.name} · ${overview.campus.city}, ${overview.campus.state}` : undefined} title="Campus and facilities">
      <p>Where things are, when they are open and who runs them. Information only: bookings, loans and registrations happen at the office named for each service.</p>
    </PageIntro>
    <nav className="filter-bar" aria-label="On this page">
      {kinds.map((g) => <a key={g.kind} className="text-link" href={`#k-${g.kind}`}>{facilityKindLabels[g.kind]}</a>)}
      <Link className="text-link" href="/contact">Office directory</Link>
    </nav>
    {facilities.length === 0 && <div className="site-card" role="status"><p>No facilities are published yet.</p></div>}
    {kinds.map((g) => <section key={g.kind} id={`k-${g.kind}`} className="site-section" aria-labelledby={`h-${g.kind}`}>
      <h2 id={`h-${g.kind}`}>{facilityKindLabels[g.kind]}</h2>
      <div className="card-grid">
        {g.list.map((f) => <article key={f.slug} id={f.slug} className="site-card facility">
          <h3>{f.name}</h3>
          <p>{f.summary}</p>
          <dl className="admission-facts">
            <div><dt>Where</dt><dd>{f.location}</dd></div>
            <div><dt>When</dt><dd>{f.hours}</dd></div>
            <div><dt>Run by</dt><dd>{f.office.name}</dd></div>
          </dl>
          {f.details.map((d, i) => <p key={i} className="muted">{d}</p>)}
          {f.policySlug && <p><Link className="text-link" href={`/policies/${f.policySlug}`}>Rules for this service</Link></p>}
          {f.slug === "central-library" && <p><Link className="text-link" href="/library">Browse course readings</Link></p>}
          {f.slug === "computer-centre" && <p><Link className="text-link" href="/account-help">Account help</Link></p>}
        </article>)}
      </div>
    </section>)}
  </>;
}
