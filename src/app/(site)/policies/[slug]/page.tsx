import { requirePortalRole } from "../../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs, Facts } from "../../../../components/site/page-parts";
import { formatDate, getPublicPolicy } from "../../../../domain/university/public-queries";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ [key: string]: string | string[] | undefined }> };
const one = (v: string | string[] | undefined) => typeof v === "string" ? v : undefined;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const policy = await getPublicPolicy((await params).slug);
  return policy ? { title: policy.title, description: policy.summary } : { title: "Policy not found" };
}

export default async function PolicyPage({ params, searchParams }: Props) {
  await requirePortalRole("student", "/policies");
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const policy = await getPublicPolicy(slug, one(query.version));
  if (!policy) notFound();
  const { shown, current, upcoming } = policy;
  const base = `/policies/${policy.slug}`;
  const kind = policy.kind === "procedure" ? "Procedure" : "Policy";
  const stateLabel = (v: number) =>
    v === current?.version ? (policy.status === "retired" ? "Last version" : "In force") : !current || v > current.version ? "Upcoming" : "Superseded";
  return <>
    <Breadcrumbs trail={[{ href: "/policies", label: "Policies and procedures" }, { label: policy.title }]}/>
    <article className="policy-detail">
      <header className="page-intro">
        <p className="page-kicker">{kind} · {policy.office.name}</p>
        <h1>{policy.title}</h1>
        <p className="page-lead">{policy.summary}</p>
        {policy.unknownVersion && <p className="notice" role="status">That version does not exist; showing the version in force.</p>}
        {policy.status === "retired" && <p className="notice" role="status">This {kind.toLowerCase()} was withdrawn{policy.retiredOn ? ` on ${formatDate(policy.retiredOn)}` : ""}. {policy.retiredNote} It is kept for reference.</p>}
        {policy.state === "superseded" && <p className="notice" role="status">
          You are reading version {shown.version}, which was replaced{policy.supersededOn ? ` on ${formatDate(policy.supersededOn)}` : ""}. {current && <Link className="text-link" href={base}>Read the version in force</Link>}
        </p>}
        {policy.state === "upcoming" && <p className="notice" role="status">
          Version {shown.version} takes effect on {formatDate(shown.effectiveFrom)}. {current ? <Link className="text-link" href={base}>Read the version in force today</Link> : "No earlier version is in force."}
        </p>}
        {policy.state === "in-force" && upcoming && policy.status !== "retired" && <p className="notice" role="status">
          A new version takes effect on {formatDate(upcoming.effectiveFrom)}. <Link className="text-link" href={`${base}?version=${upcoming.version}`}>Read version {upcoming.version}</Link>
        </p>}
        <Facts items={[
          ["Owner", policy.office.name],
          ["Applies to", policy.appliesTo],
          ["Version", String(shown.version)],
          [policy.state === "upcoming" ? "Takes effect" : "In effect from", formatDate(shown.effectiveFrom)],
          ["Approved by", shown.approvedBy && shown.approvedOn ? `${shown.approvedBy}, ${formatDate(shown.approvedOn)}` : "—"],
        ]}/>
      </header>
      <nav className="reading-index" aria-label="Policy sections"><strong>In this document</strong><ul>{shown.sections.map((s,i)=><li key={i}><a href={`#s-${i}`}>{s.heading}</a></li>)}</ul></nav>
      <div className="policy-body">
        {shown.sections.map((s, i) => <section key={i} aria-labelledby={`s-${i}`}>
          <h2 id={`s-${i}`}>{i + 1}. {s.heading}</h2>
          {s.paragraphs.map((p, j) => <p key={j}>{p}</p>)}
        </section>)}
      </div>
      <aside className="site-card policy-history" aria-labelledby="history-title">
        <h2 id="history-title">Version history</h2>
        <ol reversed>
          {policy.history.map((r) => <li key={r.version} aria-current={r.version === shown.version ? "true" : undefined}>
            <p>
              {r.version === shown.version ? <strong>Version {r.version}</strong> : <Link className="text-link" href={r.version === current?.version ? base : `${base}?version=${r.version}`}>Version {r.version}</Link>}
              {" · "}{stateLabel(r.version)} · from {formatDate(r.effectiveFrom)}
            </p>
            <p className="muted">{r.changeNote}{r.approvedBy && r.approvedOn ? ` Approved by ${r.approvedBy} on ${formatDate(r.approvedOn)}.` : ""}</p>
          </li>)}
        </ol>
      </aside>
      <footer className="notice-office">
        <h2>Questions about this {kind.toLowerCase()}</h2>
        <p>{policy.office.name} · {policy.office.location} · {policy.office.hours}</p>
      </footer>
    </article>
  </>;
}
