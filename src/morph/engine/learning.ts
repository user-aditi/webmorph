// Learned preference from dated evidence. Domain-free and pure, so the app, the tests and the learning-curve
// simulation (scripts/simulate-adaptation.ts) all use the same arithmetic.
//
// Each piece of evidence is a small signed nudge for one step under one objective: hiding it (−0.25), moving it
// up or down (±0.25), rating the view (±0.10 for every step shown) or opening the step's own page (+0.15).
// A nudge loses half its weight every HALF_LIFE_DAYS, so habits the student has dropped fade on their own.
// Evidence from other objectives counts at CROSS_OBJECTIVE strength ("never reads Notices" carries over a little).

export const HALF_LIFE_DAYS = 14;
export const CROSS_OBJECTIVE = 0.3;
const DAY = 24 * 60 * 60 * 1000;

export type Evidence<I extends string = string, S extends string = string> = { intent: I; step: S; delta: number; at: number };

export const NUDGE = { hide: -0.25, up: 0.25, down: -0.25, helpful: 0.1, notHelpful: -0.1, used: 0.15 } as const;

/** How much a nudge made at `at` still counts at `now` (1 when new, 0.5 after one half-life). */
export function decay(at: number, now: number, halfLifeDays = HALF_LIFE_DAYS) {
  if (!Number.isFinite(halfLifeDays)) return 1;
  const age = Math.max(0, now - at) / DAY;
  return Math.pow(0.5, age / halfLifeDays);
}

/** Per-step preference weight in −1..1 for one objective. */
export function learnedWeights<I extends string, S extends string>(
  evidence: Evidence<I, S>[], intent: I, now: number, halfLifeDays = HALF_LIFE_DAYS,
): Partial<Record<S, number>> {
  const sums = new Map<S, number>();
  for (const e of evidence) {
    if (!Number.isFinite(e.delta) || !Number.isFinite(e.at)) continue;
    const strength = e.intent === intent ? 1 : CROSS_OBJECTIVE;
    sums.set(e.step, (sums.get(e.step) ?? 0) + e.delta * strength * decay(e.at, now, halfLifeDays));
  }
  const out: Partial<Record<S, number>> = {};
  for (const [step, sum] of sums) {
    const w = Math.max(-1, Math.min(1, sum));
    if (Math.abs(w) >= 0.005) out[step] = Number(w.toFixed(3));
  }
  return out;
}

/** How many times a step was opened for this objective within the last `days` (for "you open it often"). */
export function recentUses<I extends string, S extends string>(evidence: Evidence<I, S>[], intent: I, step: S, now: number, days = HALF_LIFE_DAYS) {
  return evidence.filter((e) => e.intent === intent && e.step === step && e.delta === NUDGE.used && now - e.at <= days * DAY).length;
}
