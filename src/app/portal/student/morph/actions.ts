"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { requirePortalRole } from "../../../../services/portal-session";
import { intentIds, stepIds } from "../../../../morph/catalog";
import { adjustStep, saveHomeLayout, clearHistory, clearLastTask, dismissAttention, readDisplay, recordFeedback, recordStepUse, saveDisplay } from "../../../../morph/server/memory";
import { cookies } from "next/headers";
import { HttpError } from "../../../../services/http";
import { deleteView, renameView, saveView, SAVED_VIEW_LIMIT } from "../../../../domain/saved-views";
import { normalizeHomeLayout } from "../../../../morph/home-layout";
import { DISPLAY_COOKIE, displayFromCookie, newerDisplay } from "../../../../morph/display";

// Adaptation writes: only the student's own layout preferences in Redis. No records change.
const stepInput = z.strictObject({ intent: z.enum(intentIds), step: z.enum(stepIds).nullable(), action: z.enum(["pin", "unpin", "hide", "unhide", "up", "down", "unorder", "reset"]), shown: z.array(z.enum(stepIds)).max(12).optional() });
export async function adjustStepAction(input: unknown) {
  const access = await requirePortalRole("student", "/portal/student");
  const v = stepInput.parse(input);
  const ok = await adjustStep(access.user.id, v.intent, v.step, v.action, v.shown);
  refresh();
  return ok;
}

const feedbackInput = z.strictObject({ intent: z.enum(intentIds), helpful: z.boolean(), shown: z.array(z.enum(stepIds)).max(8) });
export async function feedbackAction(input: unknown) {
  const access = await requirePortalRole("student", "/portal/student");
  const v = feedbackInput.parse(input);
  const ok = await recordFeedback(access.user.id, v.intent, v.helpful, v.shown);
  refresh();
  return ok;
}

// Opening a step's own page from a composed view: a small, fading vote for that step (no re-render).
const useInput = z.strictObject({ intent: z.enum(intentIds), step: z.enum(stepIds) });
export async function stepUsedAction(input: unknown) {
  const access = await requirePortalRole("student", "/portal/student");
  const v = useInput.parse(input);
  return recordStepUse(access.user.id, v.intent, v.step);
}

export async function clearMemoryAction() {
  const access = await requirePortalRole("student", "/portal/student");
  const ok = await clearHistory(access.user.id);
  refresh();
  return ok;
}

// Forgetting the remembered task (Home's "Continue where you left off" and the header's end-task cross).
export async function clearTaskAction() {
  const access = await requirePortalRole("student", "/portal/student");
  return clearLastTask(access.user.id);
}

// Remembered display settings (larger text, high contrast, reduced motion): the account in Redis and this browser's cookie.
const displayInput = z.strictObject({ large: z.boolean().optional(), contrast: z.boolean().optional(), calm: z.boolean().optional(), rearrange: z.boolean().optional(), at: z.number().int().positive().max(8.64e15).optional() });
export async function setDisplayAction(input: unknown) {
  const access = await requirePortalRole("student", "/portal/student");
  const patch = displayInput.parse(input);
  // The page has already applied the change and written this browser's cookie; the account remembers it here,
  // without re-rendering the page.
  const cookie = (await cookies()).get(DISPLAY_COOKIE)?.value;
  const current = newerDisplay(await readDisplay(access.user.id), cookie ? displayFromCookie(cookie) : null);
  const next = { ...current, ...patch, at: patch.at ?? Date.now() };
  await saveDisplay(access.user.id, next);
  return next;
}

// Home's attention card: "Not now" hides this one situation for three days. No records change.
const attentionInput = z.strictObject({ key: z.string().regex(/^[a-z]+:[A-Za-z0-9_-]{1,24}$/) });
export async function dismissAttentionAction(input: unknown) {
  const access = await requirePortalRole("student", "/portal/student");
  const v = attentionInput.parse(input);
  const ok = await dismissAttention(access.user.id, v.key);
  refresh();
  return ok;
}

// Saved views (D1): the student's own named views, scoped to their membership. Returns a reason instead of throwing.
type ViewResult = { ok: true } | { ok: false; reason: string };
const viewReason = (error: unknown) => {
  const code = error instanceof HttpError ? error.code : error instanceof z.ZodError ? "INVALID" : null;
  if (!code) throw error;
  return ({ NAME_TAKEN: "You already have a view with that name.", TOO_MANY_VIEWS: `You can keep up to ${SAVED_VIEW_LIMIT} views. Delete one first.`, INVALID_VIEW: "This view can’t be saved.", NOT_FOUND: "That view no longer exists.", INVALID: "Use a name of 1 to 40 characters." } as Record<string, string>)[code] ?? "That didn’t work.";
};
export async function saveViewAction(input: unknown): Promise<ViewResult> {
  const access = await requirePortalRole("student", "/portal/student");
  try { await saveView(access.active, input); refresh(); return { ok: true }; } catch (e) { return { ok: false, reason: viewReason(e) }; }
}
export async function renameViewAction(input: unknown): Promise<ViewResult> {
  const access = await requirePortalRole("student", "/portal/student");
  try { await renameView(access.active, input); refresh(); return { ok: true }; } catch (e) { return { ok: false, reason: viewReason(e) }; }
}
export async function deleteViewAction(input: unknown): Promise<ViewResult> {
  const access = await requirePortalRole("student", "/portal/student");
  try { await deleteView(access.active, input); refresh(); return { ok: true }; } catch (e) { return { ok: false, reason: viewReason(e) }; }
}

// Home's arrangement: order, pinned, hidden and view. Only the student's own layout; validated by normalizeHomeLayout.
const homeInput = z.strictObject({ order: z.array(z.string().max(20)).max(20), pinned: z.array(z.string().max(20)).max(20), hidden: z.array(z.string().max(20)).max(20), view: z.string().max(12) });
export async function saveHomeLayoutAction(input: unknown) {
  const access = await requirePortalRole("student", "/portal/student");
  return saveHomeLayout(access.user.id, normalizeHomeLayout(homeInput.parse(input)));
}
