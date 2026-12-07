import { requirePortalRole } from "../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { PageIntro } from "../../../components/site/page-parts";
import { listPublicNotices, noticeCategoryLabels } from "../../../domain/university/public-queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Notices" };

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };
const one = (v: string | string[] | undefined) => typeof v === "string" ? v : undefined;

export default async function NoticesPage({ searchParams }: Props) {
  await requirePortalRole("student", "/notices");
  const params = await searchParams;
  const result = await listPublicNotices({ view: one(params.view), category: one(params.category), page: Number(one(params.page) ?? 1) || 1 });
  const href = (changes: Record<string, string | null>) => {
    const query = new URLSearchParams(Object.entries({ view: result.archive ? "archive" : null, category: result.category, ...changes }).filter((e): e is [string, string] => Boolean(e[1])));
    return "/notices" + (query.size ? `?${query}` : "");
  };
  // One plain list by month, newest first (W-100 removed the featured card above it).
  const months = new Map<string, typeof result.items>();
  for (const n of result.items) { const m = n.publishAt.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }); months.set(m, [...(months.get(m) ?? []), n]); }
  return <>
    <PageIntro title="Notices"/>
    <nav className="segmented" aria-label="Notice view">
      <Link href={href({ view: null, page: null })} aria-current={!result.archive ? "page" : undefined}>Current</Link>
      <Link href={href({ view: "archive", page: null })} aria-current={result.archive ? "page" : undefined}>Archive</Link>
    </nav>
    <nav className="chip-filter" aria-label="Category">
      <Link href={href({ category: null, page: null })} aria-current={!result.category ? "page" : undefined}>All</Link>
      {Object.entries(noticeCategoryLabels).map(([key, label]) => <Link key={key} href={href({ category: key, page: null })} aria-current={result.category === key ? "page" : undefined}>{label}</Link>)}
    </nav>
    <p role="status" className="muted">{result.total === 0 ? (result.archive ? "No archived notices in this category." : "No current notices in this category.") : `${result.total} ${result.archive ? "archived" : "current"} ${result.total === 1 ? "notice" : "notices"}`}</p>
    {result.total === 0 && <p><Link className="text-link" href={result.archive ? href({ view: null, page: null }) : href({ view: "archive", page: null })}>{result.archive ? "See current notices" : "Look in the archive"}</Link></p>}
    {[...months].map(([month, list]) => <section key={month} className="notice-month" aria-label={month}>
      <h2>{month}</h2>
      <ol className="notice-rows">{list.map((n) => <li key={n.slug} className={`cat-${n.category}`}>
        <time dateTime={n.publishAt.toISOString()}>{n.publishAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}</time>
        <span className="notice-dot" aria-hidden="true"/>
        <div><Link href={`/notices/${n.slug}`}>{n.title}</Link><small>{noticeCategoryLabels[n.category] ?? n.category} · {n.office.name}</small></div>
      </li>)}</ol>
    </section>)}
    {result.pages > 1 && <nav className="pager" aria-label="Pages">
      {result.page > 1 && <Link className="text-link" href={href({ page: String(result.page - 1) })}>Newer notices</Link>}
      {result.page < result.pages && <Link className="text-link" href={href({ page: String(result.page + 1) })}>Older notices</Link>}
    </nav>}
  </>;
}
