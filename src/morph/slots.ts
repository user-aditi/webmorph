import { z } from "zod";
import { horizons, intentIds, stepIds, type Slots } from "./catalog";

export const slotsSchema = z.strictObject({
  intents: z.array(z.enum(intentIds)).max(3),
  subject: z.string().regex(/^[A-Z]{2,6}\d{3,5}$/).nullable(),
  subjectQuery: z.string().max(60).nullable(),
  targetBasisPoints: z.number().int().min(100).max(10000),
  horizon: z.enum(horizons),
  skipTomorrow: z.boolean(),
  density: z.enum(["comfortable", "compact"]),
  textScale: z.enum(["normal", "large"]),
  contrast: z.boolean(),
  urgent: z.boolean(),
  hide: z.array(z.enum(stepIds)).max(18),
  only: z.array(z.enum(stepIds)).max(18),
}).superRefine((v, ctx) => {
  if (new Set(v.intents).size !== v.intents.length) ctx.addIssue({ code: "custom", message: "Duplicate intents" });
});

const toBase64Url = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let binary = ""; bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64Url = (value: string) => {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
};

export function encodeSlots(slots: Slots) { return toBase64Url(JSON.stringify(slotsSchema.parse(slots))); }
export function decodeSlots(value: unknown): Slots | null {
  if (typeof value !== "string" || value.length > 1200 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try { return slotsSchema.parse(JSON.parse(fromBase64Url(value))); } catch { return null; }
}

export function morphHref(query: string, prior?: Slots | null) {
  const params = new URLSearchParams({ q: query.trim().slice(0, 300) });
  if (prior) params.set("v", encodeSlots(prior));
  return `/portal/student/morph?${params.toString()}`;
}
