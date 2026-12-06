import { z } from "zod";
const contextSchema = z.strictObject({
  id: z.string().min(1).max(100), name: z.string().min(1).max(120),
  programme: z.string().min(1).max(120), batch: z.string().min(1).max(40),
  term: z.string().min(1).max(40),
  timeZone: z.string().max(80).refine((value) => {
    try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
  }),
  mode: z.literal("synthetic_demo"),
});
export const catalogSchema = z.strictObject({
  context: contextSchema,
  courses: z.array(z.strictObject({
    id: z.string().min(1), contextId: z.string().min(1), code: z.string().min(1).max(32),
    title: z.string().min(1).max(160), credits: z.number().int().min(0).max(30),
    topics: z.array(z.string().min(1).max(160)).max(50),
  })).max(100),
  exams: z.array(z.strictObject({
    id: z.string().min(1), contextId: z.string().min(1), courseCode: z.string().min(1),
    startsAt: z.iso.datetime({ offset: true }),
    durationMinutes: z.number().int().min(1).max(1440),
    status: z.enum(["scheduled", "postponed", "canceled"]),
  })).max(200),
}).superRefine((catalog, ctx) => {
  const ids = [...catalog.courses.map((c) => c.id), ...catalog.exams.map((e) => e.id)];
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "Duplicate record ID" });
  const codes = new Set(catalog.courses.map((c) => c.code));
  if (codes.size !== catalog.courses.length) ctx.addIssue({ code: "custom", message: "Duplicate course code" });
  if ([...catalog.courses, ...catalog.exams].some((record) => record.contextId !== catalog.context.id))
    ctx.addIssue({ code: "custom", message: "Mixed academic contexts" });
  if (catalog.exams.some((exam) => !codes.has(exam.courseCode)))
    ctx.addIssue({ code: "custom", message: "Unknown exam course" });
  if (!catalog.context.id.startsWith("demo-") || ids.some((id) => !id.startsWith("demo-")))
    ctx.addIssue({ code: "custom", message: "Synthetic records require demo namespace" });
});
export type Catalog = z.infer<typeof catalogSchema>;
// Public-source publication is intentionally unavailable until provenance storage/review is implemented.
