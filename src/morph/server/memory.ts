import { createHash } from "node:crypto";
import { normalizeHomeLayout, type HomeLayout } from "../home-layout";
import { withRedis, type Client } from "../../services/redis";
import { intentIds, stepIds, type IntentId, type StepId } from "../catalog";
import type { Preferences } from "../compose";
import type { Display } from "../display";
import { learnedWeights, NUDGE, recentUses, type Evidence } from "../engine/learning";

// Per-student adaptation memory in Redis. Holds only IDs, counts, dated nudges and the student's own
// short request text — never records. Expires after 30 days of inactivity.
const TTL = 60 * 60 * 24 * 30;
/** Dated preference evidence for every objective (newest first), capped. See src/morph/engine/learning.ts. */
const EVIDENCE_CAP = 200;
/** Weights stored before W-086 have no date: they count as if two weeks old (half strength) and keep fading. */
const LEGACY_AGE = 14 * 24 * 60 * 60 * 1000;
const ns = (userId: string) => "cm:mem:" + createHash("sha256").update(userId).digest("hex").slice(0, 32);
const isStep = (v: string): v is StepId => (stepIds as readonly string[]).includes(v);
const isIntent = (v: string): v is IntentId => (intentIds as readonly string[]).includes(v);

type StepEvidence = Evidence<IntentId, StepId>;

function parseEvidence(raw: string[]): StepEvidence[] {
  const out: StepEvidence[] = [];
  for (const item of raw) {
    try {
      const v = JSON.parse(item);
      if (isIntent(v.i) && isStep(v.s) && Number.isFinite(v.d) && Number.isFinite(v.at)) out.push({ intent: v.i, step: v.s, delta: Number(v.d), at: Number(v.at) });
    } catch { /* skip */ }
  }
  return out;
}

/** All dated evidence, plus undated weights from before W-086 for this objective (at half strength). */
export async function readEvidence(userId: string, intent: IntentId, now = Date.now()): Promise<StepEvidence[]> {
  return withRedis(async (r) => {
    const k = ns(userId);
    const [raw, legacy] = await Promise.all([r.lRange(`${k}:ev`, 0, EVIDENCE_CAP - 1), r.hGetAll(`${k}:w:${intent}`)]);
    const evidence = parseEvidence(raw);
    for (const [id, v] of Object.entries(legacy)) if (isStep(id) && Number(v)) evidence.push({ intent, step: id, delta: Number(v), at: now - LEGACY_AGE });
    return evidence;
  }, []);
}

export async function readPreferences(userId: string, intent: IntentId, now = Date.now()): Promise<Preferences> {
  return withRedis(async (r) => {
    const k = ns(userId);
    const [pinned, hidden, order, evidence] = await Promise.all([
      r.sMembers(`${k}:pin:${intent}`), r.sMembers(`${k}:hide:${intent}`), r.get(`${k}:order:${intent}`), readEvidence(userId, intent, now),
    ]);
    return { pinned: pinned.filter(isStep), hidden: hidden.filter(isStep), weight: learnedWeights(evidence, intent, now), order: parseOrder(order) };
  }, { pinned: [], hidden: [], weight: {}, order: [] });
}

const nudge = (m: ReturnType<Client["multi"]>, k: string, intent: IntentId, step: StepId, delta: number) =>
  m.lPush(`${k}:ev`, JSON.stringify({ i: intent, s: step, d: delta, at: Date.now() })).lTrim(`${k}:ev`, 0, EVIDENCE_CAP - 1).expire(`${k}:ev`, TTL);

/** The student opened a step's own page from a composed view: a small, fading vote for that step. */
export async function recordStepUse(userId: string, intent: IntentId, step: StepId) {
  return withRedis(async (r) => { await nudge(r.multi(), ns(userId), intent, step, NUDGE.used).exec(); return true; }, false, 600);
}

function parseOrder(raw: string | null): StepId[] {
  try { const v: unknown = raw ? JSON.parse(raw) : []; return Array.isArray(v) ? [...new Set(v.filter((x): x is StepId => typeof x === "string" && isStep(x)))].slice(0, 12) : []; } catch { return []; }
}

/** The order after moving one step a place up or down in the order the student is looking at. */
export function reorder(shown: StepId[], step: StepId, action: "up" | "down"): StepId[] | null {
  const next = [...new Set(shown)];
  const i = next.indexOf(step), j = action === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= next.length) return null;
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export async function recordVisit(userId: string, query: string, intent: IntentId) {
  await withRedis(async (r) => {
    const k = ns(userId), entry = JSON.stringify({ q: query.slice(0, 120), intent, at: Date.now() });
    await r.multi()
      .lRem(`${k}:recent`, 0, entry).lPush(`${k}:recent`, entry).lTrim(`${k}:recent`, 0, 24).expire(`${k}:recent`, TTL)
      .hIncrBy(`${k}:freq`, intent, 1).expire(`${k}:freq`, TTL)
      .exec();
  }, undefined);
}

export type StepAction = "pin" | "unpin" | "hide" | "unhide" | "up" | "down" | "unorder" | "reset";

/** One remembered change, kept so the view can say what it learned and when ("you hid Notices yesterday"). */
export type LearnedChange = { action: Exclude<StepAction, "reset"> | "helpful" | "not_helpful"; step: StepId | null; at: number };
const logChange = (m: ReturnType<Client["multi"]>, k: string, intent: IntentId, change: LearnedChange) =>
  m.lPush(`${k}:log:${intent}`, JSON.stringify(change)).lTrim(`${k}:log:${intent}`, 0, 19).expire(`${k}:log:${intent}`, TTL);

export async function readLearned(userId: string, intent: IntentId, now = Date.now()): Promise<{ changes: LearnedChange[]; helpful: number; notHelpful: number; uses: Partial<Record<StepId, number>> }> {
  return withRedis(async (r) => {
    const k = ns(userId);
    const [raw, fb, evidence] = await Promise.all([r.lRange(`${k}:log:${intent}`, 0, 19), r.hGetAll(`${k}:fb:${intent}`), readEvidence(userId, intent, now)]);
    const uses: Partial<Record<StepId, number>> = {};
    for (const step of new Set(evidence.map((e) => e.step))) { const n = recentUses(evidence, intent, step, now); if (n) uses[step] = n; }
    const changes: LearnedChange[] = [];
    for (const item of raw) {
      try {
        const v = JSON.parse(item);
        if (typeof v.action === "string" && (v.step === null || (typeof v.step === "string" && isStep(v.step))) && Number.isFinite(v.at)) changes.push({ action: v.action, step: v.step, at: Number(v.at) });
      } catch { /* skip */ }
    }
    return { changes, helpful: Number(fb.up) || 0, notHelpful: Number(fb.down) || 0, uses };
  }, { changes: [], helpful: 0, notHelpful: 0, uses: {} });
}
export async function adjustStep(userId: string, intent: IntentId, step: StepId | null, action: StepAction, shown: StepId[] = []) {
  return withRedis(async (r) => {
    const k = ns(userId), m = r.multi();
    if (action === "reset") {
      m.del([`${k}:pin:${intent}`, `${k}:hide:${intent}`, `${k}:w:${intent}`, `${k}:order:${intent}`, `${k}:log:${intent}`, `${k}:fb:${intent}`]);
      // Keep other objectives' evidence; drop this objective's.
      const keep = (await r.lRange(`${k}:ev`, 0, EVIDENCE_CAP - 1)).filter((item) => { try { return JSON.parse(item).i !== intent; } catch { return false; } });
      m.del(`${k}:ev`);
      if (keep.length) m.rPush(`${k}:ev`, keep).expire(`${k}:ev`, TTL);
    }
    else if (action === "unorder") { m.del(`${k}:order:${intent}`); logChange(m, k, intent, { action, step: null, at: Date.now() }); }
    else if (step) {
      logChange(m, k, intent, { action, step, at: Date.now() });
      if (action === "pin") m.sAdd(`${k}:pin:${intent}`, step).sRem(`${k}:hide:${intent}`, step);
      if (action === "unpin") m.sRem(`${k}:pin:${intent}`, step);
      if (action === "hide") { m.sAdd(`${k}:hide:${intent}`, step).sRem(`${k}:pin:${intent}`, step); nudge(m, k, intent, step, NUDGE.hide); }
      if (action === "unhide") m.sRem(`${k}:hide:${intent}`, step);
      // Rank higher / lower saves the whole sequence on screen with this step moved one place,
      // so the next composition for this objective (in either format) comes back in that order.
      if (action === "up" || action === "down") {
        const order = reorder(shown, step, action);
        if (order) m.set(`${k}:order:${intent}`, JSON.stringify(order), { EX: TTL });
        nudge(m, k, intent, step, action === "up" ? NUDGE.up : NUDGE.down);
      }
      m.expire(`${k}:pin:${intent}`, TTL).expire(`${k}:hide:${intent}`, TTL);
    }
    await m.exec();
    return true;
  }, false, 600);
}

export async function recordFeedback(userId: string, intent: IntentId, helpful: boolean, shown: StepId[]) {
  return withRedis(async (r) => {
    const k = ns(userId), m = r.multi().hIncrBy(`${k}:fb:${intent}`, helpful ? "up" : "down", 1).expire(`${k}:fb:${intent}`, TTL);
    logChange(m, k, intent, { action: helpful ? "helpful" : "not_helpful", step: null, at: Date.now() });
    // Helpful layouts reinforce what was shown; unhelpful ones gently decay it.
    for (const step of shown) nudge(m, k, intent, step, helpful ? NUDGE.helpful : NUDGE.notHelpful);
    await m.exec();
    return true;
  }, false, 600);
}

export type Recent = { q: string; intent: IntentId; at: number };
export async function readHistory(userId: string): Promise<{ recent: Recent[]; frequent: { intent: IntentId; count: number }[] }> {
  return withRedis(async (r) => {
    const k = ns(userId);
    const [raw, freq] = await Promise.all([r.lRange(`${k}:recent`, 0, 24), r.hGetAll(`${k}:freq`)]);
    const recent: Recent[] = [];
    for (const item of raw) {
      try { const v = JSON.parse(item); if (typeof v.q === "string" && isIntent(v.intent) && !recent.some((x) => x.q.toLowerCase() === v.q.toLowerCase())) recent.push({ q: v.q, intent: v.intent, at: Number(v.at) }); } catch { /* skip */ }
    }
    const frequent = Object.entries(freq).filter(([id]) => isIntent(id)).map(([intent, count]) => ({ intent: intent as IntentId, count: Number(count) })).sort((a, b) => b.count - a.count);
    return { recent: recent.slice(0, 6), frequent };
  }, { recent: [], frequent: [] });
}

export async function clearHistory(userId: string) {
  return withRedis(async (r) => {
    const k = ns(userId); let cursor = "0"; const keys: string[] = [];
    do { const res = await r.scan(cursor, { MATCH: `${k}:*`, COUNT: 200 }); cursor = String(res.cursor); keys.push(...res.keys); } while (cursor !== "0" && keys.length < 500);
    if (keys.length) await r.del(keys);
    return true;
  }, false, 800);
}

/** The last multi-step task the student worked through, so Home can offer to continue it on a later visit. */
export type LastTask = { href: string; title: string; steps: { id: StepId; stage: string; source: string }[]; at: number; when: number };
const taskHref = /^\/portal\/student(?:\/morph)?\?[^#\s]{1,400}$/; // W-098: Home; old workspace links still accepted

export async function saveLastTask(userId: string, task: Omit<LastTask, "when">) {
  if (!taskHref.test(task.href) || !task.steps.length || task.steps.length > 12 || task.steps.some((s) => !isStep(s.id))) return false;
  const value: LastTask = { ...task, title: task.title.slice(0, 80), at: Math.max(0, Math.min(task.at, task.steps.length - 1)), when: Date.now(),
    steps: task.steps.map((s) => ({ id: s.id, stage: s.stage.slice(0, 60), source: s.source.startsWith("/") ? s.source.slice(0, 80) : "/portal/student" })) };
  return withRedis(async (r) => {
    await r.set(`${ns(userId)}:task`, JSON.stringify(value), { EX: TTL });
    // The step reached in this view, so a saved view opens where the student left it (on any device).
    await r.set(`${ns(userId)}:pos:${viewKey(value.href)}`, value.steps[value.at].id, { EX: TTL });
    return true;
  }, false, 600);
}

/** One key per view address, whatever the parameter order or encoding. */
export function viewKey(href: string) {
  const url = new URL(href, "http://x"); url.searchParams.sort(); url.hash = "";
  return createHash("sha256").update(url.pathname + "?" + url.searchParams.toString()).digest("hex").slice(0, 24);
}

/** The step reached in each of these view addresses, if the student has worked through it. */
export async function readStepsReached(userId: string, hrefs: string[]): Promise<Record<string, StepId>> {
  if (!hrefs.length) return {};
  return withRedis(async (r) => {
    const values = await r.mGet(hrefs.map((h) => `${ns(userId)}:pos:${viewKey(h)}`));
    return Object.fromEntries(hrefs.flatMap((h, i) => (values[i] && isStep(values[i]!) ? [[h, values[i] as StepId]] : [])));
  }, {});
}

export async function readLastTask(userId: string): Promise<LastTask | null> {
  return withRedis(async (r) => {
    const raw = await r.get(`${ns(userId)}:task`);
    try { const v = raw ? JSON.parse(raw) as LastTask : null; return v && taskHref.test(v.href) && Array.isArray(v.steps) && v.steps.length && v.steps.every((s) => isStep(s.id)) ? v : null; } catch { return null; }
  }, null);
}

export async function clearLastTask(userId: string) {
  return withRedis(async (r) => { await r.del(`${ns(userId)}:task`); return true; }, false, 600);
}

/** Display settings follow the account to other devices (the cookie only covers this browser). */
export async function readDisplay(userId: string): Promise<Display | null> {
  return withRedis(async (r) => {
    const raw = await r.get(`${ns(userId)}:display`);
    try { const v = raw ? JSON.parse(raw) : null; return v ? { large: v.large === true, contrast: v.contrast === true, calm: v.calm === true, ...(v.rearrange === true ? { rearrange: true } : {}), ...(Number.isSafeInteger(v.at) && v.at > 0 ? { at: v.at } : {}) } : null; } catch { return null; }
  }, null);
}
export async function saveDisplay(userId: string, display: Display) {
  return withRedis(async (r) => { await r.set(`${ns(userId)}:display`, JSON.stringify(display), { EX: TTL * 12 }); return true; }, false, 600);
}

/** The student's own Home arrangement (W-098), kept with the account like display settings. */
export async function readHomeLayout(userId: string): Promise<HomeLayout> {
  return withRedis(async (r) => {
    const raw = await r.get(`${ns(userId)}:home`);
    try { return normalizeHomeLayout(raw ? JSON.parse(raw) : null); } catch { return normalizeHomeLayout(null); }
  }, normalizeHomeLayout(null));
}
export async function saveHomeLayout(userId: string, layout: HomeLayout) {
  return withRedis(async (r) => { await r.set(`${ns(userId)}:home`, JSON.stringify(normalizeHomeLayout(layout)), { EX: TTL * 12 }); return true; }, false, 600);
}

/** Home's attention card can be dismissed for three days; a key names one situation (e.g. "attendance:CS2101"). */
const ATTENTION_TTL = 60 * 60 * 24 * 3;
const attentionKey = /^[a-z]+:[A-Za-z0-9_-]{1,24}$/;
export async function dismissAttention(userId: string, key: string) {
  if (!attentionKey.test(key)) return false;
  return withRedis(async (r) => {
    const k = ns(userId);
    await r.multi().set(`${k}:attn:${key}`, "1", { EX: ATTENTION_TTL }).sAdd(`${k}:attn`, key).expire(`${k}:attn`, ATTENTION_TTL).exec();
    return true;
  }, false, 600);
}
/** Brings every dismissed attention card back (used by the browser-test setup so runs start the same). */
export async function clearDismissed(userId: string) {
  return withRedis(async (r) => {
    const k = ns(userId), keys = await r.sMembers(`${k}:attn`);
    await r.del([`${k}:attn`, ...keys.map((key) => `${k}:attn:${key}`)]);
    return keys.length;
  }, 0, 600);
}
export async function readDismissed(userId: string, keys: string[]): Promise<Set<string>> {
  const valid = keys.filter((k) => attentionKey.test(k));
  if (!valid.length) return new Set();
  return withRedis(async (r) => {
    const found = await Promise.all(valid.map((k) => r.exists(`${ns(userId)}:attn:${k}`)));
    return new Set(valid.filter((_, i) => found[i]));
  }, new Set<string>());
}
