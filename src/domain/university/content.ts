// Loads and validates offices, calendar events and notices; defines the public visibility rule.
// Reads files from disk: server/seed/test use only.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import { calendarFileSchema, noticeFileSchema, officeFileSchema, parseAudience, policyFileSchema } from "../../contracts/content";
import type { InstitutionFixture } from "../../contracts/university";
import { normalizePolicies, validatePolicies } from "./policies";

type Status = "draft" | "published" | "retired";
type AudienceKind = ReturnType<typeof parseAudience>["kind"];

export type OfficeRow = { id: string; code: string; name: string; location: string; hours: string };
export type EventRow = {
  id: string; termId: string; title: string; category: z.output<typeof calendarFileSchema>["events"][number]["cat"]; startsOn: string; endsOn: string;
  description: string | null; audienceKind: AudienceKind; audienceRef: string | null; status: Status; contentHash: string;
};
export type NoticeRow = {
  id: string; slug: string; reference: string; title: string; summary: string; body: string[]; category: string; officeId: string;
  audienceKind: AudienceKind; audienceRef: string | null; status: Status; publishAt: Date; expiresAt: Date | null; relatedEventId: string | null; contentHash: string;
};

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

/** Public visibility rule shared by queries and tests: published, public audience, already published. */
export function isPublicNotice(n: { status: Status; audienceKind: AudienceKind; publishAt: Date }, now: Date) {
  return n.status === "published" && n.audienceKind === "public" && n.publishAt.getTime() <= now.getTime();
}
export const isCurrentNotice = (n: { expiresAt: Date | null }, now: Date) => n.expiresAt === null || n.expiresAt.getTime() > now.getTime();
export const isPublicEvent = (e: { status: Status; audienceKind: AudienceKind }) => e.status === "published" && e.audienceKind === "public";

export function normalizeContent(institution: InstitutionFixture, raw: { offices: unknown; calendar: unknown; notices: unknown; policies: unknown }) {
  const problems: string[] = [];
  const parse = <S extends z.ZodType>(name: string, schema: S, value: unknown): z.output<S> | null => {
    const parsed = schema.safeParse(value);
    if (parsed.success) return parsed.data;
    problems.push(...parsed.error.issues.slice(0, 5).map((i) => `${name} ${i.path.join(".")}: ${i.message}`));
    return null;
  };
  const officeFile = parse("offices.json", officeFileSchema, raw.offices);
  const calendarFile = parse("calendar.json", calendarFileSchema, raw.calendar);
  const noticeFile = parse("notices.json", noticeFileSchema, raw.notices);
  const policyFile = parse("policies.json", policyFileSchema, raw.policies);

  const offices: OfficeRow[] = officeFile?.offices ?? [];
  const events: EventRow[] = (calendarFile?.events ?? []).map((e) => {
    const { kind, ref } = parseAudience(e.audience);
    const row = { id: e.id, termId: e.term, title: e.title, category: e.cat, startsOn: e.from, endsOn: e.to ?? e.from, description: e.desc ?? null, audienceKind: kind, audienceRef: ref, status: e.status };
    return { ...row, contentHash: hash(row) };
  });
  const officeByCode = new Map(offices.map((o) => [o.code, o]));
  const notices: NoticeRow[] = (noticeFile?.notices ?? []).map((n) => {
    const { kind, ref } = parseAudience(n.audience);
    const row = {
      id: `wmu-notice-${n.slug}`, slug: n.slug, reference: n.ref, title: n.title, summary: n.summary, body: n.body, category: n.cat,
      officeId: officeByCode.get(n.office)?.id ?? `missing:${n.office}`, audienceKind: kind, audienceRef: ref, status: n.status,
      publishAt: new Date(n.publish), expiresAt: n.expires ? new Date(n.expires) : null, relatedEventId: n.event ?? null,
    };
    return { ...row, contentHash: hash(row) };
  });
  const policies = normalizePolicies(policyFile, new Map(offices.map((o) => [o.code, o.id])));
  problems.push(...validateContent(institution, offices, events, notices), ...validatePolicies(policies));
  return { offices, events, notices, policies, problems };
}

/** Reference data a notice or calendar entry is checked against; built from fixtures (seed) or the database (portal). */
export type ContentContext = {
  terms: Map<string, { name: string; startsOn: string; endsOn: string }>;
  offices: Map<string, { code: string }>;
  audiences: Record<Exclude<AudienceKind, "public" | "role">, Set<string>>;
  events: Map<string, { status: Status; audienceKind: AudienceKind }>;
};

export function contextFromInstitution(institution: InstitutionFixture, offices: OfficeRow[], events: EventRow[]): ContentContext {
  return {
    terms: new Map(institution.terms.map((t) => [t.id, t])),
    offices: new Map(offices.map((o) => [o.id, o])),
    audiences: {
      department: new Set(institution.departments.map((d) => d.id)),
      programme: new Set(institution.programmes.map((p) => p.id)),
      cohort: new Set(institution.cohorts.map((c) => c.id)),
    },
    events: new Map(events.map((e) => [e.id, e])),
  };
}

const dayMs = 86_400_000;
function audienceProblems(ctx: ContentContext, label: string, kind: AudienceKind, ref: string | null) {
  if (kind === "public" || kind === "role") return [];
  return !ref || !ctx.audiences[kind].has(ref) ? [`${label}: unknown ${kind} audience ${ref}`] : [];
}

/** Checks one calendar entry. Dates are ISO days (YYYY-MM-DD). */
export function eventProblems(ctx: ContentContext, e: { id: string; termId: string; startsOn: string; endsOn: string; audienceKind: AudienceKind; audienceRef: string | null }) {
  const term = ctx.terms.get(e.termId);
  if (!term) return [`${e.id}: unknown term ${e.termId}`];
  const problems: string[] = [];
  if (e.endsOn < e.startsOn) problems.push(`${e.id}: ends before it starts`);
  // Registration may open a month before term; results and vacation may fall up to 45 days after.
  const earliest = Date.parse(term.startsOn) - 30 * dayMs, latest = Date.parse(term.endsOn) + 45 * dayMs;
  if (Date.parse(e.startsOn) < earliest || Date.parse(e.endsOn) > latest) problems.push(`${e.id}: dates fall outside ${term.name}`);
  return [...problems, ...audienceProblems(ctx, e.id, e.audienceKind, e.audienceRef)];
}

/** Checks one notice. A notice without a reference has not been published yet. */
export function noticeProblems(ctx: ContentContext, n: {
  slug: string; reference: string | null; officeId: string; status: Status; audienceKind: AudienceKind; audienceRef: string | null;
  publishAt: Date; expiresAt: Date | null; relatedEventId: string | null;
}) {
  const problems: string[] = [];
  const office = ctx.offices.get(n.officeId);
  if (!office) problems.push(`${n.slug}: unknown office ${n.officeId.replace(/^missing:/, "")}`);
  if (n.reference) {
    const [code, year] = n.reference.split("/");
    if (office && office.code !== code) problems.push(`${n.slug}: reference ${n.reference} does not match the issuing office`);
    const publishYear = new Date(n.publishAt.getTime() + 5.5 * 3_600_000).getUTCFullYear();
    if (Number(year) !== publishYear) problems.push(`${n.slug}: reference year ${year} differs from publication year ${publishYear}`);
  } else if (n.status !== "draft") problems.push(`${n.slug}: a published notice needs a reference`);
  if (n.expiresAt && n.expiresAt <= n.publishAt) problems.push(`${n.slug}: expires before it is published`);
  problems.push(...audienceProblems(ctx, n.slug, n.audienceKind, n.audienceRef));
  if (n.relatedEventId) {
    const event = ctx.events.get(n.relatedEventId);
    if (!event) problems.push(`${n.slug}: unknown related event ${n.relatedEventId}`);
    else if (n.audienceKind === "public" && n.status === "published" && !isPublicEvent(event)) problems.push(`${n.slug}: public notice links to a non-public calendar entry`);
  }
  return problems;
}

export function validateContent(institution: InstitutionFixture, offices: OfficeRow[], events: EventRow[], notices: NoticeRow[]) {
  const problems: string[] = [];
  const unique = (label: string, values: string[]) => {
    const seen = new Set<string>();
    for (const v of values) { if (seen.has(v)) problems.push(`Duplicate ${label} ${v}`); seen.add(v); }
  };
  unique("office id", offices.map((o) => o.id)); unique("office code", offices.map((o) => o.code));
  unique("event id", events.map((e) => e.id)); unique("notice slug", notices.map((n) => n.slug)); unique("notice reference", notices.map((n) => n.reference));
  const ctx = contextFromInstitution(institution, offices, events);
  for (const e of events) problems.push(...eventProblems(ctx, e));
  for (const n of notices) problems.push(...noticeProblems(ctx, n));
  return problems;
}

export function loadUniversityContent(institution: InstitutionFixture, root = path.join(process.cwd(), "fixtures")) {
  const dir = path.join(root, "university", "content");
  const read = (file: string) => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as unknown;
  return normalizeContent(institution, { offices: read("offices.json"), calendar: read("calendar.json"), notices: read("notices.json"), policies: read("policies.json") });
}
