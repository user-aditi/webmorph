// Policies and their revisions: normalisation, validation, which revision is in force, and the
// rule that published revision text is never edited in place. Pure functions; no database access.
import { createHash } from "node:crypto";
import type { z } from "zod";
import type { policyFileSchema } from "../../contracts/content";

type Status = "draft" | "published" | "retired";
export type PolicySection = { heading: string; paragraphs: string[] };
export type PolicyRevisionRow = {
  id: string; policyId: string; version: number; status: "draft" | "published"; effectiveFrom: string;
  approvedBy: string | null; approvedOn: string | null; changeNote: string; sections: PolicySection[]; contentHash: string;
};
export type PolicyRow = {
  id: string; slug: string; title: string; kind: "policy" | "procedure"; summary: string; appliesTo: string; officeId: string;
  status: Status; retiredOn: string | null; retiredNote: string | null; revisions: PolicyRevisionRow[];
};

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
// A withdrawal removes any draft too, so its precondition covers every revision the editor saw.
export const policyStateHash=(policy:{status:string;revisions:{id:string;status:string;contentHash:string}[]})=>hash({status:policy.status,revisions:policy.revisions.map(r=>({id:r.id,status:r.status,contentHash:r.contentHash})).sort((a,b)=>a.id.localeCompare(b.id))});

/** Hash of everything a reader relies on in a revision; status is excluded so a draft can be published unchanged. */
export const revisionHash = (text: { effectiveFrom: string; approvedBy: string | null; approvedOn: string | null; changeNote: string; sections: PolicySection[] }) =>
  hash({ effectiveFrom: text.effectiveFrom, approvedBy: text.approvedBy, approvedOn: text.approvedOn, changeNote: text.changeNote, sections: text.sections.map((s) => ({ heading: s.heading, paragraphs: s.paragraphs })) });

export function normalizePolicies(file: z.output<typeof policyFileSchema> | null, officeIdByCode: Map<string, string>): PolicyRow[] {
  return (file?.policies ?? []).map((p) => {
    const id = `wmu-policy-${p.slug}`;
    return {
      id, slug: p.slug, title: p.title, kind: p.kind, summary: p.summary, appliesTo: p.appliesTo,
      officeId: officeIdByCode.get(p.office) ?? `missing:${p.office}`, status: p.status,
      retiredOn: p.retired?.on ?? null, retiredNote: p.retired?.note ?? null,
      revisions: p.revisions.map((r) => {
        // The hash covers everything a reader relies on; status is excluded so a draft can be published unchanged.
        const text = {
          effectiveFrom: r.effective, approvedBy: r.approvedBy ?? null, approvedOn: r.approvedOn ?? null, changeNote: r.note,
          sections: r.sections.map((s) => ({ heading: s.h, paragraphs: s.p })),
        };
        return { id: `${id}-v${r.version}`, policyId: id, version: r.version, status: r.status, ...text, contentHash: revisionHash(text) };
      }),
    };
  });
}

export function validatePolicies(policies: PolicyRow[]) {
  const problems: string[] = [];
  const slugs = new Set<string>();
  for (const p of policies) {
    if (slugs.has(p.slug)) problems.push(`Duplicate policy slug ${p.slug}`);
    slugs.add(p.slug);
    if (p.officeId.startsWith("missing:")) problems.push(`${p.slug}: unknown office ${p.officeId.slice(8)}`);
    p.revisions.forEach((r, i) => { if (r.version !== i + 1) problems.push(`${p.slug}: versions must run 1, 2, 3… in order; found ${r.version} at position ${i + 1}`); });
    const published = p.revisions.filter((r) => r.status === "published");
    for (let i = 1; i < published.length; i++)
      if (published[i].effectiveFrom <= published[i - 1].effectiveFrom) problems.push(`${p.slug}: version ${published[i].version} must take effect after version ${published[i - 1].version}`);
    for (const r of published) if (r.approvedOn && r.approvedOn > r.effectiveFrom) problems.push(`${p.slug}: version ${r.version} takes effect before it was approved`);
    const lastPublished = published.at(-1)?.version ?? 0;
    for (const r of p.revisions) if (r.status === "draft" && r.version < lastPublished) problems.push(`${p.slug}: draft version ${r.version} is older than published version ${lastPublished}`);
    if (p.status !== "draft" && published.length === 0) problems.push(`${p.slug}: a ${p.status} policy needs at least one published revision`);
    if (p.status === "retired") {
      if (!p.retiredOn) problems.push(`${p.slug}: a withdrawn policy needs a withdrawal date and note`);
      else if (published.some((r) => r.effectiveFrom >= p.retiredOn!)) problems.push(`${p.slug}: withdrawn on ${p.retiredOn}, before a revision takes effect`);
    } else if (p.retiredOn) problems.push(`${p.slug}: only a retired policy may have a withdrawal date`);
  }
  return problems;
}

/**
 * Published revisions are a record of what applied when. Returns a problem for each published revision whose text
 * would change, that would go back to draft, or that would disappear. A changed rule needs a new version.
 */
export function publishedRevisionChanges(existing: { id: string; status: string; contentHash: string }[], incoming: { id: string; status: string; contentHash: string }[]) {
  const next = new Map(incoming.map((r) => [r.id, r]));
  const problems: string[] = [];
  for (const before of existing) {
    if (before.status !== "published") continue;
    const after = next.get(before.id);
    if (!after) problems.push(`${before.id}: a published revision cannot be removed`);
    else if (after.status !== "published") problems.push(`${before.id}: a published revision cannot return to draft`);
    else if (after.contentHash !== before.contentHash) problems.push(`${before.id}: published text cannot be edited; add a new version instead`);
  }
  return problems;
}

/**
 * Chooses what a reader sees on a given day. Drafts are never selected. `current` is the latest published
 * revision already in effect; `upcoming` is the next published revision that takes effect later.
 */
export function selectRevisions<R extends { version: number; status: string; effectiveFrom: Date }>(revisions: R[], today: Date) {
  const published = revisions.filter((r) => r.status === "published").sort((a, b) => a.version - b.version);
  const inForce = published.filter((r) => r.effectiveFrom.getTime() <= today.getTime());
  return { published, current: inForce.at(-1) ?? null, upcoming: published.find((r) => r.effectiveFrom.getTime() > today.getTime()) ?? null };
}
