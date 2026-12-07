import { withRedis } from "../../services/redis";

/**
 * Operations counters for the AI layer (document 32 F3). Each interpretation adds to hourly counters in Redis: how it
 * was answered (rules, follow-up, the model, the plan cache, or the rules because the model was wanted but skipped
 * or failed) and the time the model path took. Counts and milliseconds only, never request text or who asked.
 * Kept 26 hours. The evaluation runner turns counting off (MORPH_OPS=off). Without Redis nothing is counted and the panel says so.
 */
export const OPS_FIELDS = ["rules", "follow-up", "model", "cache", "fallback", "modelMs", "views", "recordsMs", "interpretMs", "composeUs"] as const;
export type OpsField = (typeof OPS_FIELDS)[number];
export type OpsOutcome = "rules" | "follow-up" | "model" | "cache" | "fallback";
const HOUR = 3_600_000;
const key = (hour: number, field: OpsField) => `cm:ops:${hour}:${field}`;

export async function recordResolution(outcome: OpsOutcome, ms: number, now = Date.now()) {
  if (process.env.MORPH_OPS === "off") return false; // the evaluation runner: its requests are not live traffic
  const hour = Math.floor(now / HOUR);
  return withRedis(async (r) => {
    const k = key(hour, outcome);
    if (await r.incr(k) === 1) await r.expire(k, 26 * 3600);
    if (outcome === "model") {
      const t = key(hour, "modelMs");
      await r.incrBy(t, Math.max(0, Math.round(ms)));
      await r.expire(t, 26 * 3600);
    }
    return true;
  }, false);
}

/** Server time per phase of one composed view: reading records, interpreting, composing (no request text). */
export async function recordPhases(ms: { records: number; interpret: number; compose: number }, now = Date.now()) {
  if (process.env.MORPH_OPS === "off") return false;
  const hour = Math.floor(now / HOUR);
  return withRedis(async (r) => {
    const add = async (f: OpsField, n: number) => { const k = key(hour, f); await r.incrBy(k, Math.max(0, Math.round(n))); await r.expire(k, 26 * 3600); };
    await add("views", 1); await add("recordsMs", ms.records); await add("interpretMs", ms.interpret); await add("composeUs", ms.compose * 1000); // microseconds: composing takes well under a millisecond
    return true;
  }, false);
}

/** Times the phases of one composed view: each lap is the time since the previous lap or restart. */
export function phaseClock() {
  let last = performance.now();
  const spent = { records: 0, interpret: 0, compose: 0 };
  return {
    lap(phase: keyof typeof spent) { const now = performance.now(); spent[phase] = now - last; last = now; },
    restart() { last = performance.now(); },
    record: () => recordPhases(spent),
  };
}

export type OpsSummary = {
  requests: number; byOutcome: Record<OpsOutcome, number>;
  modelCalls: number; cacheHitRate: number | null; modelAvgMs: number | null;
  /** Average server time per composed view, by phase. */
  phases: { views: number; recordsMs: number; interpretMs: number; composeMs: number } | null;
};

/** The last 24 hours, summed from the hourly counters; null when Redis cannot be reached. */
export async function readOps(now = Date.now()): Promise<OpsSummary | null> {
  const hour = Math.floor(now / HOUR), hours = Array.from({ length: 24 }, (_, i) => hour - i);
  const keys = hours.flatMap((h) => OPS_FIELDS.map((f) => key(h, f)));
  const values = await withRedis((r) => r.mGet(keys), null);
  if (!values) return null;
  const sum = (f: OpsField) => values.reduce((n, v, i) => n + (OPS_FIELDS[i % OPS_FIELDS.length] === f ? Number(v ?? 0) : 0), 0);
  const byOutcome = { rules: sum("rules"), "follow-up": sum("follow-up"), model: sum("model"), cache: sum("cache"), fallback: sum("fallback") };
  const views = sum("views"), modelCalls = byOutcome.model, wanted = byOutcome.model + byOutcome.cache;
  return {
    requests: Object.values(byOutcome).reduce((a, b) => a + b, 0), byOutcome, modelCalls,
    cacheHitRate: wanted ? byOutcome.cache / wanted : null,
    modelAvgMs: modelCalls ? Math.round(sum("modelMs") / modelCalls) : null,
    phases: views ? { views, recordsMs: Math.round(sum("recordsMs") / views), interpretMs: Math.round(sum("interpretMs") / views), composeMs: Math.round(sum("composeUs") / views) / 1000 } : null,
  };
}
