import { requirePortalRole } from "../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs, PageIntro } from "../../../components/site/page-parts";
import { calendarCategoryLabels, formatDate, getPublicCalendar, termSlug, todayInIndia } from "../../../domain/university/public-queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Academic calendar" };

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };
const one = (v: string | string[] | undefined) => typeof v === "string" ? v : undefined;
const monthKey = (d: Date) => d.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const shortDate = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const termStatus = { active: "Current term", upcoming: "Upcoming", archived: "Archived" } as const;

export default async function CalendarPage({ searchParams }: Props) {
  await requirePortalRole("student", "/calendar");
  const params = await searchParams;
  const calendar = await getPublicCalendar({ term: one(params.term), category: one(params.category) });
  const today = todayInIndia();
  const term = calendar.term;
  const href = (changes: Record<string, string | null>) => {
    const query = new URLSearchParams(Object.entries({ term: term ? termSlug(term.id) : null, category: calendar.category, ...changes }).filter((e): e is [string, string] => Boolean(e[1])));
    return "/calendar" + (query.size ? `?${query}` : "");
  };
  const months = new Map<string, typeof calendar.events>();
  for (const e of calendar.events) months.set(monthKey(e.startsOn), [...(months.get(monthKey(e.startsOn)) ?? []), e]);
  return <>
    <Breadcrumbs trail={[{ label: "Academic calendar" }]}/>
    <PageIntro title="Academic calendar">
      {term ? <p>{term.name}: teaching from {formatDate(term.startsOn)} to {formatDate(term.endsOn)}. Dates for registration, assessments, examinations, holidays and university events.</p> : <p>No academic terms are published.</p>}
    </PageIntro>
    {calendar.unknownTerm && <p className="notice" role="status">That term is not in the calendar; showing the {term?.name}.</p>}
    <form className="filter-bar" action="/calendar" method="get">
      <label>Term<select name="term" defaultValue={term ? termSlug(term.id) : ""}>
        {calendar.terms.map((t) => <option key={t.id} value={termSlug(t.id)}>{t.name} · {termStatus[t.status]}</option>)}
      </select></label>
      <label>Type<select name="category" defaultValue={calendar.category ?? ""}>
        <option value="">All dates</option>
        {Object.entries(calendarCategoryLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <button className="primary-button" type="submit">Show</button>
      {calendar.category && <Link className="text-link" href={href({ category: null })}>Show all types</Link>}
    </form>
    {months.size > 1 && <nav className="year-strip" aria-label="Months">{[...months].map(([month, events]) => {
      const has = events.some((e) => e.startsOn <= today && e.endsOn >= today) || (events[0].startsOn.getUTCMonth() === today.getUTCMonth() && events[0].startsOn.getUTCFullYear() === today.getUTCFullYear());
      return <a key={month} href={`#m-${month.replace(/\s/g, "-")}`} aria-current={has ? "true" : undefined}>
        {month.split(" ")[0].slice(0, 3)}<span className="dots" aria-hidden="true">{events.slice(0, 8).map((e) => <i key={e.id} className={`cat-${e.category}`}/>)}</span><span className="sr-only">, {events.length} dates</span>
      </a>;
    })}</nav>}
    {term?.status === "archived" && <p className="notice" role="status">This is an archived term, kept for reference.</p>}
    {calendar.events.length === 0 && <div className="site-card" role="status"><p>No published dates{calendar.category ? ` of type “${calendarCategoryLabels[calendar.category]}”` : ""} for this term yet.</p></div>}
    {[...months].map(([month, events]) => <section key={month} className="site-section calendar-month" aria-labelledby={`m-${month.replace(/\s/g, "-")}`}>
      <h2 id={`m-${month.replace(/\s/g, "-")}`}>{month}</h2>
      <ol className="calendar-list">
        {events.map((e) => {
          const state = e.endsOn < today ? "past" : e.startsOn <= today ? "now" : "upcoming";
          const range = e.startsOn.getTime() === e.endsOn.getTime() ? shortDate(e.startsOn) : `${shortDate(e.startsOn)} – ${shortDate(e.endsOn)}`;
          return <li key={e.id} className={`calendar-entry cat-${e.category} ${state}`}>
            <time dateTime={e.startsOn.toISOString().slice(0, 10)}>{range}</time>
            <div>
              <h3>{e.title} {state === "now" && <span className="status-pill">Happening now</span>}</h3>
              <p className="muted">{calendarCategoryLabels[e.category]}{e.description ? ` · ${e.description}` : ""}</p>
              {e.notices.map((n) => <p key={n.slug}><Link className="text-link" href={`/notices/${n.slug}`}>Notice: {n.title}</Link></p>)}
            </div>
          </li>;
        })}
      </ol>
    </section>)}
  </>;
}
