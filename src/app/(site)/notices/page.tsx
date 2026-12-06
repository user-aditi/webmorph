import { requirePortalRole } from "../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { PageIntro } from "../../../components/site/page-parts";
import { formatDate, listPublicNotices, noticeCategoryLabels } from "../../../domain/university/public-queries";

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
    <ol className="notice-cards">
      {result.items.map((n) => <li key={n.slug} className={`notice-card cat-${n.category}`}>
        <div className="notice-card-top"><span className="notice-cat">{noticeCategoryLabels[n.category] ?? n.category}</span><time dateTime={n.publishAt.toISOString()}>{formatDate(n.publishAt)}</time></div>
        <h2><Link href={`/notices/${n.slug}`}>{n.title}</Link></h2>
        <p>{n.summary}</p>
        <div className="notice-card-foot"><small>{n.office.name} · {n.reference}{result.archive && n.expiresAt ? ` · expired ${formatDate(n.expiresAt)}` : ""}</small><Link className="text-link" href={`/notices/${n.slug}`} aria-label={`Read ${n.title}`}>Read</Link></div>
      </li>)}
    </ol>
    {result.pages > 1 && <nav className="pager" aria-label="Pages">
      {result.page > 1 && <Link className="text-link" href={href({ page: String(result.page - 1) })}>Newer notices</Link>}
      {result.page < result.pages && <Link className="text-link" href={href({ page: String(result.page + 1) })}>Older notices</Link>}
    </nav>}
  </>;
}
