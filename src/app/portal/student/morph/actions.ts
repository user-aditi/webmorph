"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { requirePortalRole } from "../../../../services/portal-session";
import { intentIds, stepIds } from "../../../../morph/catalog";
import { adjustStep, clearHistory, clearLastTask, readDisplay, recordFeedback, saveDisplay } from "../../../../morph/server/memory";
import { cookies } from "next/headers";
import { DISPLAY_COOKIE, displayFromCookie, newerDisplay } from "../../../../morph/display";

// Adaptation writes: only the student's own layout preferences in Redis. No records change.
const stepInput = z.strictObject({ intent: z.enum(intentIds), step: z.enum(stepIds).nullable(), action: z.enum(["pin", "unpin", "hide", "unhide", "up", "down", "unorder", "reset"]), shown: z.array(z.enum(stepIds)).max(12).optional() });
export async function adjustStepAction(input: unknown) {
  const access = await requirePortalRole("student", "/portal/student/morph");
  const v = stepInput.parse(input);
  const ok = await adjustStep(access.user.id, v.intent, v.step, v.action, v.shown);
  refresh();
  return ok;
}

const feedbackInput = z.strictObject({ intent: z.enum(intentIds), helpful: z.boolean(), shown: z.array(z.enum(stepIds)).max(8) });
export async function feedbackAction(input: unknown) {
  const access = await requirePortalRole("student", "/portal/student/morph");
  const v = feedbackInput.parse(input);
  const ok = await recordFeedback(access.user.id, v.intent, v.helpful, v.shown);
  refresh();
  return ok;
}

export async function clearMemoryAction() {
  const access = await requirePortalRole("student", "/portal/student/morph");
  const ok = await clearHistory(access.user.id);
  refresh();
  return ok;
}

// Forgetting the remembered task (Home's "Continue where you left off" and the header's end-task cross).
export async function clearTaskAction() {
  const access = await requirePortalRole("student", "/portal/student/morph");
  return clearLastTask(access.user.id);
}

// Remembered display settings (larger text, high contrast, reduced motion): the account in Redis and this browser's cookie.
const displayInput = z.strictObject({ large: z.boolean().optional(), contrast: z.boolean().optional(), calm: z.boolean().optional(), at: z.number().int().positive().max(8.64e15).optional() });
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
