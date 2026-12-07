import { reserveAiQuota } from "../../services/ai-quota";
import { createHash } from "node:crypto";
import { withRedis } from "../../services/redis";
import { recordResolution } from "./ops";
import { IntentProviderError, studentLlmConfig } from "../../services/student-llm";
import { defaultSlots, type IntentId, type Slots } from "../catalog";
import { detect, type Detection } from "../detect";
import { slotsSchema } from "../slots";
import { interpretWithModel, type ModelSlots } from "./llm";
import { aiStatus, markAiDown, markAiUp } from "./ai-status";

export type Resolution = {
  status: "supported" | "clarify" | "unsupported";
  slots: Slots;
  source: "rules" | "model" | "cache" | "follow-up";
  confidence: number;
  ms: number;
  message: string;
  notes: string[];
  detection: Detection;
  /** Objectives to choose from when the request is ambiguous (status "clarify"). */
  choices: IntentId[];
  /** Why the model was not used, when it was asked and failed (category and HTTP status). Diagnostic only. */
  providerError?: string;
};

/** Below this rule confidence, with a close runner-up and no model decision, Morph asks instead of guessing. */
export const CLARIFY_BELOW = 0.55;
const DEFAULT_CHOICES: IntentId[] = ["week_plan", "exam_prep", "attendance_recovery", "fees"];
const QUESTION_WORDS = /^(what|when|where|who|why|how|which|is|are|can|could|do|does|did|will|should|am)(?= |$)|\?/;

/** The objectives the rules found some evidence for, strongest first (question and subject focus are not choices). */
export function candidatesFrom(detection: Detection) {
  return detection.scores.filter((s) => s.score > 0 && s.intent !== "question" && s.intent !== "subject_focus").slice(0, 3);
}

const PLAN_TTL = 60 * 60 * 24 * 7;
const MODEL_PER_MINUTE = 20;
export const planKey = (query: string, prior: Slots | null) =>
  "cm:plan:v1:" + createHash("sha256").update(query.toLowerCase().replace(/\s+/g, " ").trim() + "|" + JSON.stringify(prior?.intents ?? [])).digest("hex");

export function fromModel(model: ModelSlots, prior: Slots | null): Slots {
  const base = prior ? structuredClone(prior) : structuredClone(defaultSlots);
  return slotsSchema.parse({
    ...base, intents: [...new Set(model.intents)].slice(0, 3), subject: base.subject, subjectQuery: model.subjectQuery,
    targetBasisPoints: model.targetBasisPoints, horizon: model.horizon, skipTomorrow: model.skipTomorrow,
    density: model.density, textScale: model.textScale, contrast: model.contrast, urgent: model.urgent,
    hide: [...new Set(model.hide)], only: [...new Set(model.only)],
  });
}

/**
 * Per-student burst limit. It fails closed: when Redis cannot be reached the limit cannot be counted, so the model
 * is not called and the rules answer ("unavailable"). Pages still render without Redis.
 */
export async function modelAllowed(userId: string): Promise<"ok" | "limited" | "unavailable"> {
  const bucket = `cm:rl:model:${createHash("sha256").update(userId).digest("hex").slice(0, 24)}:${Math.floor(Date.now() / 60000)}`;
  return withRedis<"ok" | "limited" | "unavailable">(async (r) => {
    const n = await r.incr(bucket);
    if (n === 1) await r.expire(bucket, 70);
    return n <= MODEL_PER_MINUTE ? "ok" : "limited";
  }, "unavailable");
}

export async function resolveIntent(input: { query: string; prior: Slots | null; userId: string; clientIp?: string | null; enrolled: { code: string; title: string }[]; signal?: AbortSignal }): Promise<Resolution> {
  const started = performance.now();
  const detection = detect(input.query, input.prior);
  const notes: string[] = [];
  let slots = detection.slots, source: Resolution["source"] = detection.followUp ? "follow-up" : "rules", confidence = detection.confidence, message = "";
  let choices: IntentId[] = [];
  const done = (status: Resolution["status"]): Resolution => {
    const ms = Math.round(performance.now() - started);
    // Counts only (F3): the model was wanted and ready but the rules answered = a fallback.
    const fellBack = source === "rules" && detection.needsModel && studentLlmConfig().ready && status !== "unsupported";
    void recordResolution(fellBack ? "fallback" : source, ms).catch(() => undefined);
    return { status, slots, source, confidence, ms, message, notes, detection, choices, providerError };
  };
  const candidates = candidatesFrom(detection);
  let modelDecided = false, modelClarify = "", providerError: string | undefined;

  if (detection.unsupported) { message = detection.unsupported; return done("unsupported"); }

  // Presentation words alone ("everything urgent in large text") restyle the day view; no model needed.
  const d0 = detection.slots;
  if (!d0.intents.length && !d0.subject && !d0.subjectQuery && (d0.urgent || d0.textScale === "large" || d0.density === "compact" || d0.contrast)) {
    slots = { ...d0, intents: input.prior?.intents.length ? input.prior.intents : ["today"] };
    confidence = 0.7;
    return done("supported");
  }

  if (detection.needsModel && studentLlmConfig().ready) {
    const key = planKey(input.query, input.prior);
    const cached = await withRedis((r) => r.get(key), null);
    let model: ModelSlots | null = null;
    if (cached) { try { model = JSON.parse(cached) as ModelSlots; source = "cache"; } catch { model = null; } }
    const allowed = model ? "ok" : await aiStatus() === "offline" ? "offline" : await modelAllowed(input.userId);
    if (allowed === "offline") notes.push("AI offline — local rules answered.");
    else if (allowed === "unavailable") notes.push("AI paused while its usage limit can’t be checked — local rules answered.");
    // Per-student burst limit (Redis), then the per-visitor caps in PostgreSQL (services/ai-quota).
    else if (!model && allowed === "ok" && await reserveAiQuota(input.userId, input.clientIp ?? null).catch(() => false)) {
      try {
        model = await interpretWithModel(input.query, input.prior, input.signal);
        source = "model";
        await markAiUp();
        if (model.status !== "clarify") await withRedis((r) => r.set(key, JSON.stringify(model), { EX: PLAN_TTL }), null);
      } catch (error) {
        const category = error instanceof IntentProviderError ? error.category : "provider";
        providerError = category + (error instanceof IntentProviderError && error.status ? ` ${error.status}` : "");
        // An unreachable or slow provider trips the breaker; a request-specific problem does not.
        if (category === "provider" || category === "timeout") await markAiDown();
        notes.push(category === "budget" ? "AI budget reached — used local rules." : "AI interpretation was unavailable — used local rules.");
      }
    } else if (!model) notes.push("AI rate limit reached — used local rules.");
    if (model) {
      // Model unsure or out of scope: fall through, so a recognised enrolled subject still gets its
      // subject view, and anything else gets the honest answer page below.
      if (model.status === "unsupported" || model.status === "clarify" || !model.intents.length) slots = { ...slots, intents: [] };
      else { slots = fromModel(model, input.prior?.intents.length ? input.prior : null); modelDecided = true; }
      if (model.status === "clarify") modelClarify = model.message;
      // Keep an explicit course code the rules found; the model only supplies literal words.
      if (detection.slots.subject) slots.subject = detection.slots.subject;
      // Explicit presentation words the rules saw are facts about the request, not guesses.
      const d = detection.slots;
      if (d.density === "compact") slots.density = "compact";
      if (d.textScale === "large") slots.textScale = "large";
      if (d.contrast) slots.contrast = true;
      if (d.urgent) slots.urgent = true;
      if (d.skipTomorrow) { slots.skipTomorrow = true; slots.horizon = "tomorrow"; }
      if (d.targetBasisPoints !== 7500) slots.targetBasisPoints = d.targetBasisPoints;
      for (const h of d.hide) if (!slots.hide.includes(h)) slots.hide.push(h);
      if (slots.intents.length) confidence = Math.max(confidence, 0.85);
    }
  }

  // Resolve the subject against current enrolment only. Unknown codes never broaden silently.
  if (slots.subject && !input.enrolled.some((e) => e.code === slots.subject)) {
    notes.push(`${slots.subject} isn’t one of your enrolled subjects, so all subjects are shown.`);
    slots = { ...slots, subject: null };
  }
  if (!slots.subject && slots.subjectQuery) {
    const words = slots.subjectQuery.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !["and", "the", "for", "my"].includes(w));
    const matches = input.enrolled.filter((e) => words.length && words.every((w) => e.title.toLowerCase().includes(w) || e.code.toLowerCase() === w));
    const acronym = input.enrolled.filter((e) => e.title.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("").toLowerCase() === slots.subjectQuery!.toLowerCase().replace(/\s/g, ""));
    const found = matches.length === 1 ? matches[0] : acronym.length === 1 ? acronym[0] : null;
    if (found) slots = { ...slots, subject: found.code };
  }
  if (!slots.intents.length && slots.subject) slots = { ...slots, intents: ["subject_focus"] };

  // Ask instead of guessing (document 28 §5.1): the model asked, or the rules are unsure between close
  // objectives with no model decision, or a short request names no objective at all.
  const close = candidates.length >= 2 && candidates[1].score >= candidates[0].score * 0.6;
  const vague = !slots.intents.length && !slots.subject && input.query.trim().split(/\s+/).length <= 3 && !QUESTION_WORDS.test(input.query.trim().toLowerCase());
  const unsure = !modelDecided && !detection.followUp && !slots.only.length && confidence < CLARIFY_BELOW && close;
  if (!slots.subject && (modelClarify || unsure || vague)) {
    choices = candidates.length >= 2 ? candidates.map((c) => c.intent) : [...new Set([...candidates.map((c) => c.intent), ...DEFAULT_CHOICES])].slice(0, 4);
    message = modelClarify || (candidates.length >= 2 ? "Your request fits more than one objective. Pick the one you mean." : "I couldn’t tell what you want to work on. Pick an objective, or say more.");
    slots = { ...slots, intents: [] };
    return done("clarify");
  }

  // Any other question gets a straight answer from published reference content, or an honest "nothing about that".
  if (!slots.intents.length && /[a-z]{3}/i.test(input.query)) slots = { ...slots, intents: ["question"] };
  if (!slots.intents.length) {
    message = "I couldn’t tell what you want to work on. Try one of the objectives below, or mention attendance, exams, results, placements, fees or your week.";
    return done("clarify");
  }
  return done("supported");
}
