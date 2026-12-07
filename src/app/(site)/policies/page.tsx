import { requirePortalRole } from "../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs, PageIntro } from "../../../components/site/page-parts";
import { formatDate, listPublicPolicies } from "../../../domain/university/public-queries";
import { ListFilter } from "../../../components/ui/list-filter";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Policies and procedures", description: "University policies and procedures, with the version in force, its owner and its history." };

type Item = Awaited<ReturnType<typeof listPublicPolicies>>[number];

function PolicyItem({ p }: { p: Item }) {
  return <li className="site-card policy-item" data-filter={`${p.title} ${p.summary} ${p.office.name} ${p.appliesTo}`}>
    <h3><Link className="text-link" href={`/policies/${p.slug}`}>{p.title}</Link></h3>
    <p>{p.summary}</p>
    <p className="muted">
      {p.office.name} · Applies to: {p.appliesTo}
      <br/>
      {p.status === "retired" && p.retiredOn ? `Withdrawn on ${formatDate(p.retiredOn)}` :
        p.current ? `Version ${p.current.version}, in effect since ${formatDate(p.current.effectiveFrom)}` :
        p.upcoming ? `Takes effect on ${formatDate(p.upcoming.effectiveFrom)}` : ""}
    </p>
    {p.status !== "retired" && p.upcoming && p.current && <p><span className="status-pill">Version {p.upcoming.version} takes effect {formatDate(p.upcoming.effectiveFrom)}</span></p>}
  </li>;
}

export default async function PoliciesPage() {
  await requirePortalRole("student", "/policies");
  const policies = await listPublicPolicies();
  const active = policies.filter((p) => p.status !== "retired");
  const groups = [
    { id: "policies", title: "Policies", list: active.filter((p) => p.kind === "policy") },
    { id: "procedures", title: "Procedures", list: active.filter((p) => p.kind === "procedure") },
  ];
  const withdrawn = policies.filter((p) => p.status === "retired");
  return <>
    <Breadcrumbs trail={[{ label: "Policies and procedures" }]}/>
    <PageIntro title="Policies and procedures">
      <p>The rules the university works by. Each page shows the version in force today, who owns it, who it applies to, and every earlier version.</p>
    </PageIntro>
    <div className="policy-layout">
    <aside className="policy-side">
      <ListFilter target="policy-groups" label="Search policies" placeholder="e.g. attendance, hostel"/>
      <nav aria-label="Groups"><ul>{groups.filter((g) => g.list.length).map((g) => <li key={g.id}><a href={`#h-${g.id}`}>{g.title}<span>{g.list.length}</span></a></li>)}{withdrawn.length > 0 && <li><a href="#h-withdrawn">Withdrawn<span>{withdrawn.length}</span></a></li>}</ul></nav>
    </aside>
    <div id="policy-groups">
    {policies.length === 0 && <div className="site-card" role="status"><p>No policies are published yet.</p></div>}
    {groups.filter((g) => g.list.length).map((g) => <section key={g.id} className="site-section" data-filter-group aria-labelledby={`h-${g.id}`}>
      <h2 id={`h-${g.id}`}>{g.title}</h2>
      <ul className="policy-list">{g.list.map((p) => <PolicyItem key={p.slug} p={p}/>)}</ul>
    </section>)}
    {withdrawn.length > 0 && <section className="site-section" data-filter-group aria-labelledby="h-withdrawn">
      <h2 id="h-withdrawn">Withdrawn</h2>
      <p className="muted">No longer in force. Kept for reference.</p>
      <ul className="policy-list">{withdrawn.map((p) => <PolicyItem key={p.slug} p={p}/>)}</ul>
    </section>}
    </div>
    </div>
  </>;
}
