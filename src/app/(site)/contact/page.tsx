import { requirePortalRole } from "../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs, PageIntro } from "../../../components/site/page-parts";
import { getUniversityOverview } from "../../../domain/university/public-queries";
import { listOffices } from "../../../domain/university/site-queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contact and office directory" };

// "Who handles what" (docs/34 phase 4): each everyday question points to the office card that answers it.
const finder = [["Fees and payments", "ACC"], ["Exams and results", "EC"], ["Certificates and transcripts", "REG"], ["Timetable and courses", "AO"], ["Placements", "TPO"], ["Library", "LIB"], ["Hostel and student life", "SA"], ["Admissions", "ADM"]] as const;

export default async function ContactPage() {
  await requirePortalRole("student", "/contact");
  const [offices, overview] = await Promise.all([listOffices(), getUniversityOverview()]);
  return <>
    <Breadcrumbs trail={[{ label: "Contact" }]}/>
    <PageIntro title="Contact and office directory">
      <p>Every office, where to find it and when it is open{overview?.campus ? `, on the ${overview.campus.name} in ${overview.campus.city}` : ""}. Offices answer questions in person; this website does not send messages. For which office handles what, see <Link className="text-link" href="/help">Help</Link>.</p>
    </PageIntro>
    <nav className="finder" aria-label="Who handles what">
      <b>Who handles</b>
      <ul>{finder.filter(([, code]) => offices.some((o) => o.code === code)).map(([q, code]) => <li key={code}><a href={`#${code.toLowerCase()}`}>{q}<span aria-hidden="true"> →</span></a></li>)}</ul>
    </nav>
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
