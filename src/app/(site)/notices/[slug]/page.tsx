import { requirePortalRole } from "../../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs, Facts } from "../../../../components/site/page-parts";
import { formatDate, formatDateTime, getPublicNotice, noticeCategoryLabels, termSlug } from "../../../../domain/university/public-queries";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const notice = await getPublicNotice((await params).slug);
  return notice ? { title: notice.title, description: notice.summary } : { title: "Notice not found" };
}

export default async function NoticePage({ params }: Props) {
  await requirePortalRole("student", "/notices");
  const notice = await getPublicNotice((await params).slug);
  if (!notice) notFound();
  const event = notice.relatedEvent;
  const sameDay = event && event.startsOn.getTime() === event.endsOn.getTime();
  return <>
    <Breadcrumbs trail={[{ href: "/notices", label: "Notices" }, { label: notice.reference ?? notice.title }]}/>
    <article className="notice-detail">
      <header className="page-intro">
        <p className="page-kicker">{noticeCategoryLabels[notice.category] ?? notice.category} · {notice.reference}</p>
        <h1>{notice.title}</h1>
        {notice.expired && <p className="notice" role="status">This notice expired on {formatDate(notice.expiresAt as Date)} and is kept for reference. <Link className="text-link" href="/notices">See current notices</Link></p>}
        <Facts items={[
          ["Issued by", notice.office.name],
          ["Published", <time key="p" dateTime={notice.publishAt.toISOString()}>{formatDateTime(notice.publishAt)}</time>],
          ["Valid until", notice.expiresAt ? formatDate(notice.expiresAt) : "Until further notice"],
          ["Reference", notice.reference],
        ]}/>
      </header>
      <div className="notice-body">{notice.body.map((p, i) => <p key={i}>{p}</p>)}</div>
      {event && <aside className="site-card related-event">
        <h2>In the academic calendar</h2>
        <p><strong>{event.title}</strong> · {sameDay ? formatDate(event.startsOn) : `${formatDate(event.startsOn)} to ${formatDate(event.endsOn)}`}</p>
        <Link className="text-link" href={`/calendar?term=${termSlug(event.term.id)}`}>Open the calendar for this term</Link>
      </aside>}
      <footer className="notice-office">
        <h2>Questions about this notice</h2>
        <p>{notice.office.name} · {notice.office.location} · {notice.office.hours}</p>
        {notice.revision > 1 && <p className="provenance">This notice has been revised (revision {notice.revision}).</p>}
      </footer>
    </article>
  </>;
}
