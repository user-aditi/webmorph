// Loads the public reference corpus (policies in force, calendar, current notices, offices, facilities).
// Public content only, cached in memory for five minutes; private records never enter it.
import { getDatabase } from "../../services/database";
import { getPublicPolicy, listPublicNotices, listPublicPolicies, publicEventWhere } from "../../domain/university/public-queries";
import { listFacilities, listOffices } from "../../domain/university/site-queries";
import type { KnowledgeDoc } from "./search";

let cached: { at: number; docs: KnowledgeDoc[] } | null = null;
const portalPages: { href: string; title: string; paragraphs: string[] }[] = [
  { href: "/account-help", title: "Account, sign-in and password", paragraphs: ["Sign in with your issued student email and password. Passwords cannot be changed or recovered from this demonstration portal; ask the project operator if you are locked out. Never send your password to anyone."] },
  { href: "/portal/student/profile", title: "Your profile, resume and skills", paragraphs: ["Your profile holds your contact details, resume upload and skills. Placements use these to match you with companies."] },
  { href: "/portal/student/planner", title: "Planner tasks and reminders", paragraphs: ["Add personal tasks with due dates, mark them done and see them on Home and in Morph views."] },
  { href: "/portal/student/timetable", title: "Weekly timetable", paragraphs: ["Your weekly class timetable with rooms and timings for every enrolled subject."] },
];
const iso = (d: Date) => d.toISOString().slice(0, 10);

export async function knowledgeDocs(): Promise<KnowledgeDoc[]> {
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) return cached.docs;
  const [policies, events, notices, offices, facilities] = await Promise.all([
    listPublicPolicies(),
    getDatabase().calendarEvent.findMany({ where: publicEventWhere, orderBy: { startsOn: "asc" }, select: { id: true, title: true, category: true, startsOn: true, endsOn: true, description: true } }),
    listPublicNotices({}),
    listOffices(),
    listFacilities(),
  ]);
  const full = await Promise.all(policies.filter((p) => p.status === "published").map((p) => getPublicPolicy(p.slug)));
  const docs: KnowledgeDoc[] = [];
  for (const p of full) {
    if (!p) continue;
    p.shown.sections.forEach((s, i) => docs.push({ id: `policy:${p.slug}:${i}`, kind: "policy", title: p.title, heading: s.heading, paragraphs: s.paragraphs, href: `/policies/${p.slug}#s-${i}`, source: `${p.title} · version ${p.shown.version}` }));
  }
  for (const e of events) docs.push({ id: `calendar:${e.id}`, kind: "calendar", title: e.title, category: e.category, paragraphs: [e.description ?? ""].filter(Boolean), date: iso(e.startsOn), endDate: iso(e.endsOn), href: "/calendar", source: "Academic calendar" });
  for (const n of notices.items) docs.push({ id: `notice:${n.slug}`, kind: "notice", title: n.title, category: n.category, paragraphs: [n.summary], date: iso(n.publishAt), href: `/notices/${n.slug}`, source: `Notice · ${n.office.name}` });
  for (const o of offices) docs.push({ id: `office:${o.code}`, kind: "office", title: o.name, paragraphs: [`${o.name} is in ${o.location}. Open ${o.hours}.`, ...o.people.slice(0, 3).map((x) => `${x.name}, ${x.designation}.`)], href: "/contact", source: "Office directory" });
  for (const f of facilities) docs.push({ id: `facility:${f.slug}`, kind: "facility", title: f.name, category: f.kind, paragraphs: [`${f.summary} Location: ${f.location}. Hours: ${f.hours}.`, ...f.details], href: "/campus", source: "Campus facilities" });
  // The portal's own help, so "change my password" or "where do I upload my resume" lands on the right page.
  for (const pg of portalPages) docs.push({ id: `page:${pg.href}`, kind: "page", title: pg.title, paragraphs: pg.paragraphs, href: pg.href, source: "CampusMorph help" });
  cached = { at: Date.now(), docs };
  return docs;
}

/** Policy titles, for "here is what I can answer" when nothing matches. */
export async function knownTopics() {
  const docs = await knowledgeDocs();
  return [...new Map(docs.filter((d) => d.kind === "policy").map((d) => [d.title, d.href.split("#")[0]])).entries()].map(([title, href]) => ({ title, href }));
}
