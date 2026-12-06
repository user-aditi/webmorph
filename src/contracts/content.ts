import { z } from "zod";

// Hand-authored public-information fixtures: offices, academic calendar and notices.
// Text is plain; markup characters are rejected so nothing can be rendered as HTML.
export const plain = (min: number, max: number) => z.string().min(min).max(max).refine((s) => !/[<>]/.test(s), "Plain text only; no markup");
export const day = z.iso.date();
export const instant = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?\+05:30$/, "Use an India time offset, e.g. 2026-07-10T10:00+05:30")
  .refine(value=>z.iso.datetime({offset:true}).safeParse(value.replace(/T(\d{2}:\d{2})(?=\+)/,"T$1:00")).success,"Invalid calendar date or time");
export const audiencePattern = /^(public|role:(student|faculty|staff|admin)|(department|programme|cohort):wmu-[a-z0-9-]+)$/;
const audience = z.string().regex(audiencePattern).default("public");
const status = z.enum(["draft", "published", "retired"]).default("published");

export const officeFileSchema = z.strictObject({
  origin: z.literal("project_authored"), note: z.string().optional(),
  offices: z.array(z.strictObject({
    id: z.string().regex(/^wmu-office-[a-z]+$/), code: z.string().regex(/^[A-Z]{2,4}$/), name: plain(3, 80), location: plain(3, 120), hours: plain(3, 120),
  })).min(1),
});

export const calendarCategories = ["teaching", "examination", "registration", "holiday", "deadline", "event", "administrative"] as const;
export const calendarFileSchema = z.strictObject({
  origin: z.literal("project_authored"), note: z.string().optional(),
  events: z.array(z.strictObject({
    id: z.string().regex(/^wmu-event-[a-z0-9-]+$/), term: z.string(), title: plain(3, 120), cat: z.enum(calendarCategories),
    from: day, to: day.optional(), desc: plain(10, 400).optional(), audience, status,
  })).min(1),
});

export const noticeCategories = ["academic", "examination", "holiday", "student-affairs", "library", "placement", "general"] as const;
export const noticeFileSchema = z.strictObject({
  origin: z.literal("project_authored"), note: z.string().optional(),
  notices: z.array(z.strictObject({
    slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(80), ref: z.string().regex(/^[A-Z]{2,4}\/\d{4}\/\d{3}$/),
    title: plain(8, 140), summary: plain(20, 300), body: z.array(plain(20, 1200)).min(1).max(8),
    cat: z.enum(noticeCategories),
    office: z.string().regex(/^[A-Z]{2,4}$/), audience, status, publish: instant, expires: instant.optional(), event: z.string().optional(),
  })).min(1),
});

// Policies keep one identity; text lives in numbered revisions. Drafts carry no approval yet.
const policySection = z.strictObject({ h: plain(3, 80), p: z.array(plain(20, 1200)).min(1).max(6) });
const policyRevision = z.strictObject({
  version: z.number().int().min(1), effective: day, status: z.enum(["draft", "published"]).default("published"),
  approvedBy: plain(3, 80).optional(), approvedOn: day.optional(), note: plain(10, 400), sections: z.array(policySection).min(1).max(12),
}).refine((r) => r.status === "draft" || (r.approvedBy && r.approvedOn), "A published revision needs approvedBy and approvedOn");
export const policyFileSchema = z.strictObject({
  origin: z.literal("project_authored"), note: z.string().optional(),
  policies: z.array(z.strictObject({
    slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(80), title: plain(5, 120), kind: z.enum(["policy", "procedure"]),
    office: z.string().regex(/^[A-Z]{2,4}$/), appliesTo: plain(5, 200), summary: plain(20, 300),
    status: z.enum(["draft", "published", "retired"]).default("published"), retired: z.strictObject({ on: day, note: plain(10, 300) }).optional(),
    revisions: z.array(policyRevision).min(1),
  })).min(1),
});

// Public site content: standing pages, people, facilities and admissions with fee schedules.
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(80);
const officeCode = z.string().regex(/^[A-Z]{2,4}$/);
const textSection = z.strictObject({ h: plain(3, 80), p: z.array(plain(20, 1200)).min(1).max(6) });
export const pageFileSchema = z.strictObject({
  origin: z.literal("project_authored"), note: z.string().optional(),
  pages: z.array(z.strictObject({
    slug, title: plain(3, 120), summary: plain(20, 300), office: officeCode.optional(), updated: day,
    status: z.enum(["draft", "published", "retired"]).default("published"), sections: z.array(textSection).min(1).max(12),
  })).min(1),
});
export const peopleFileSchema = z.strictObject({
  origin: z.literal("project_authored"), note: z.string().optional(),
  people: z.array(z.strictObject({
    slug, name: plain(4, 80), designation: plain(4, 80), head: z.boolean().default(false),
    department: z.string().regex(/^[a-z]+$/).optional(), office: officeCode.optional(),
    qualifications: z.array(plain(2, 120)).min(1).max(5), areas: z.array(plain(3, 80)).min(1).max(6),
    teaches: z.array(z.string().regex(/^[A-Z]{2,3}\d{4}$/)).max(6).default([]),
    location: plain(5, 120), hours: plain(5, 120), bio: plain(20, 400),
    status: z.enum(["draft", "published", "retired"]).default("published"),
  }).refine((p) => Boolean(p.department) !== Boolean(p.office), "A person belongs to exactly one department or office")).min(1),
});
export const facilityKinds = ["academic", "residential", "services", "health", "sports", "transport"] as const;
export const facilityFileSchema = z.strictObject({
  origin: z.literal("project_authored"), note: z.string().optional(),
  facilities: z.array(z.strictObject({
    slug, name: plain(3, 80), kind: z.enum(facilityKinds), office: officeCode, policy: slug.optional(),
    location: plain(5, 160), hours: plain(5, 200), summary: plain(20, 300), details: z.array(plain(20, 600)).min(1).max(6),
    status: z.enum(["draft", "published", "retired"]).default("published"),
  })).min(1),
});
export const admissionsFileSchema = z.strictObject({
  origin: z.literal("project_authored"), note: z.string().optional(),
  academicYear: z.string().regex(/^\d{4}–\d{2}$/), intakeYear: z.number().int().min(2020).max(2100),
  programmes: z.array(z.strictObject({
    programme: z.string().regex(/^wmu-[a-z0-9-]+$/), eligibility: plain(20, 600), selection: plain(20, 600),
    status: z.enum(["draft", "published", "retired"]).default("published"),
    fees: z.array(z.strictObject({ head: plain(3, 60), rupees: z.number().int().positive().max(10_000_000), per: z.enum(["year", "semester", "once"]) })).min(1).max(12),
  })).min(1),
});

export type OfficeFile = z.infer<typeof officeFileSchema>;
export type CalendarFile = z.infer<typeof calendarFileSchema>;
export type NoticeFile = z.infer<typeof noticeFileSchema>;
export type PolicyFile = z.infer<typeof policyFileSchema>;

/** Splits "programme:wmu-mba" into the stored kind and reference. */
export function parseAudience(value: string): { kind: "public" | "role" | "department" | "programme" | "cohort"; ref: string | null } {
  if (value === "public") return { kind: "public", ref: null };
  const [kind, ref] = value.split(":") as ["role" | "department" | "programme" | "cohort", string];
  return { kind, ref };
}
