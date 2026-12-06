import { z } from "zod";
export const sourceManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  status: z.enum(["no_public_sources_reviewed", "reviewed"]),
  sources: z.array(z.strictObject({
    id: z.string().min(1).max(100),
    url: z.url().refine((value) => value.startsWith("https://"), "HTTPS source required"),
    title: z.string().min(1).max(300),
    contextId: z.string().min(1).max(100),
    retrievedAt: z.iso.datetime({ offset: true }),
    issueDate: z.iso.date().nullable(),
    revision: z.string().min(1).max(100),
    hash: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
    rights: z.enum(["link_only", "structured_reuse_permitted"]),
    verificationStatus: z.literal("approved"),
    reviewedBy: z.string().min(1).max(100),
    pageRef: z.string().min(1).max(120),
  })).max(100),
}).superRefine((manifest, ctx) => {
  if ((manifest.status === "reviewed") !== (manifest.sources.length > 0))
    ctx.addIssue({ code: "custom", message: "Manifest status contradicts source count" });
  if (new Set(manifest.sources.map((s) => s.id)).size !== manifest.sources.length)
    ctx.addIssue({ code: "custom", message: "Duplicate source ID" });
});
// This validates metadata, not retrieval permissions or publication rights.
