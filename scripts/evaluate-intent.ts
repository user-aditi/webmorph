// Held-out intent evaluation (document 28 §5.1). Runs fixtures/evaluation/held-out.json through the same
// routing the workspace uses and writes fixtures/evaluation/results/latest.json.
//
//   npx tsx scripts/evaluate-intent.ts --mode rules      rules only (no model), every case
//   npx tsx scripts/evaluate-intent.ts --mode combined   rules, then the model where the rules defer (the app's behaviour)
//   npx tsx scripts/evaluate-intent.ts --mode model      the model alone on every interpretation case
//
// Each run replaces its mode in results/latest.json and is appended to results/history.json.
//
//   npx tsx scripts/evaluate-intent.ts --mode rules --check   (npm run eval:check; CI)
// compares a rules-only run with fixtures/evaluation/baseline.json, writes nothing, and fails if intent or case
// accuracy falls more than 2 points below the baseline. Cases that passed in the baseline and now fail are listed.
// Raising the baseline is deliberate: --mode rules --write-baseline, recorded with a W- entry.
//
// Model calls are paced to the provider budget (LLM_REQUESTS_PER_MINUTE) and the plan cache is bypassed,
// so latency is real. Only the authored request text and typed prior intents are sent; no records.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

type IntentId = string;
type Expect = { status: string; primary?: IntentId; primaryAny?: IntentId[]; include?: IntentId[]; slots?: Record<string, unknown>; found?: string | null; href?: string; alsoAccept?: Expect };
type Case = { id: string; category: string; query: string; prior?: IntentId[]; expect: Expect };
type Got = { status: string; intents: IntentId[]; slots: Record<string, unknown> | null; found?: string | null; href?: string; choices?: IntentId[]; source?: string };

const mode = (process.argv[process.argv.indexOf("--mode") + 1] ?? "rules") as "rules" | "combined" | "model";
if (!["rules", "combined", "model"].includes(mode)) throw new Error("--mode rules | combined | model");
// --set messy runs fixtures/evaluation/messy.json (document 32 B2) and writes results/messy-latest.json instead.
const setArg = process.argv.indexOf("--set");
const setName = (setArg > 0 ? process.argv[setArg + 1] : "held-out") as "held-out" | "messy";
if (!["held-out", "messy"].includes(setName)) throw new Error("--set held-out | messy");
const check = process.argv.includes("--check"), writeBaseline = process.argv.includes("--write-baseline");
if ((check || writeBaseline) && (mode !== "rules" || setName !== "held-out")) throw new Error("--check and --write-baseline compare rules-only runs on the held-out set; add --mode rules");
const BASELINE = "fixtures/evaluation/baseline.json", TOLERANCE = 2;
const limitArg = process.argv.indexOf("--limit");
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : Infinity;
if (mode === "rules") process.env.LLM_ENABLED = "false";
process.env.MORPH_OPS = "off"; // evaluation requests are not counted in the live operations panel (F3)
const set = JSON.parse(readFileSync(`fixtures/evaluation/${setName}.json`, "utf8")) as { frozen: string; enrolled: { code: string; title: string }[]; cases: Case[] };

function intentOk(e: Expect, g: Got): boolean {
  if (e.status !== g.status) return e.alsoAccept ? intentOk(e.alsoAccept, g) : false;
  if (e.status === "navigate") return e.href === g.href;
  if (e.status === "enrolment") return (e.found ?? null) === (g.found ?? null);
  if (e.status !== "compose") return true;
  const primary = g.intents[0];
  if (e.primary && primary !== e.primary) return false;
  if (e.primaryAny && !e.primaryAny.includes(primary)) return false;
  return (e.include ?? []).every((i) => g.intents.includes(i));
}

function slotMisses(e: Expect, g: Got): string[] {
  if (!e.slots) return [];
  if (!g.slots) return Object.keys(e.slots);
  return Object.entries(e.slots).filter(([k, v]) => {
    const got = g.slots![k];
    if (k === "hide") return !(v as string[]).every((x) => (got as string[]).includes(x));
    if (k === "only") return JSON.stringify([...(got as string[])].sort()) !== JSON.stringify([...(v as string[])].sort());
    return got !== v;
  }).map(([k]) => k);
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);
const quantile = (xs: number[], q: number) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { defaultSlots } = await import("../src/morph/catalog");
  const { detect } = await import("../src/morph/detect");
  const { routeRequest } = await import("../src/morph/server/route");
  const { planKey, fromModel } = await import("../src/morph/server/resolve");
  const { interpretWithModel } = await import("../src/morph/server/llm");
  const { studentLlmConfig } = await import("../src/services/student-llm");
  const { aiStatus } = await import("../src/morph/server/ai-status");
  const { findEnrolled } = await import("../src/morph/enrolment");
  const { withRedis } = await import("../src/services/redis");

  const ready = studentLlmConfig().ready;
  if (mode !== "rules" && !ready) throw new Error("The model is not configured (LLM_ENABLED, LLM_MODEL, LLM_API_KEY). Run --mode rules instead.");
  if (mode !== "rules" && await aiStatus() === "offline") throw new Error("The AI breaker is open; wait two minutes or run demo:check --reset.");
  const perMinute = Number(process.env.LLM_REQUESTS_PER_MINUTE || 8);
  // Stay under both the provider budget and the per-student model limit (20 a minute in resolve.ts), which the
  // runner's own account would otherwise hit and silently measure as a rules fallback.
  const gap = Math.ceil(60000 / Math.max(1, Math.min(perMinute, 20) - 1));
  let lastCall = 0, modelCalls = 0, modelErrors = 0, breakerWaits = 0, retries = 0;
  // The provider turned the call away (as opposed to answering badly): rate limit, budget, breaker or no call made.
  const refused = (r: { providerError?: string | null; notes: string[] }) =>
    r.providerError ? /429|5\d\d|budget|timeout|network/i.test(r.providerError) : r.notes.some((n) => /AI (rate limit|budget|offline)/.test(n));
  const fallbackReasons: Record<string, number> = {};
  // An open AI breaker would silently measure the rules fallback; wait for it to close instead.
  const breakerClosed = async () => { while (await aiStatus() === "offline") { breakerWaits++; await sleep(10000); } };
  const pace = async () => { const wait = lastCall + gap - Date.now(); if (wait > 0) await sleep(wait); lastCall = Date.now(); };

  const cases = set.cases.filter((c) => mode !== "model" || !["navigation", "enrolment"].includes(c.category)).slice(0, limit);
  const rows: { id: string; category: string; query: string; ok: boolean; intentOk: boolean; slotMisses: string[]; ms: number; model: boolean; expect: Expect; got: Got }[] = [];

  for (const c of cases) {
    const prior = c.prior ? { ...structuredClone(defaultSlots), intents: c.prior } as typeof defaultSlots : null;
    let got: Got, ms = 0, model = false;
    if (mode === "model") {
      await pace(); model = true; modelCalls++;
      const t = performance.now();
      try {
        let m;
        for (let retry = 0; ; retry++) {
          try { m = await interpretWithModel(c.query, prior); break; }
          catch (error) { if (retry >= 2 || !/429|5\d\d|budget|timeout|network/i.test((error as Error).message)) throw error; retries++; await sleep(5000); await pace(); modelCalls++; }
        }
        ms = Math.round(performance.now() - t);
        if (m.status !== "supported" || !m.intents.length) got = { status: m.status === "unsupported" ? "unsupported" : "clarify", intents: [], slots: null };
        else {
          const slots = fromModel(m, prior?.intents.length ? prior : null) as unknown as Record<string, unknown>;
          const words = (m.subjectQuery ?? "") as string;
          slots.subject = words ? findEnrolled(words, set.enrolled)?.code ?? null : null;
          got = { status: "compose", intents: m.intents, slots };
        }
      } catch (error) { modelErrors++; ms = Math.round(performance.now() - t); got = { status: "error:" + (error as Error).message, intents: [], slots: null }; }
    } else {
      const d = detect(c.query, prior);
      model = mode === "combined" && d.needsModel && !d.unsupported;
      // A provider refusal (rate limit, budget, open breaker) is not a misunderstanding: such a case is retried
      // up to twice once the breaker has closed, and the retries are counted. What still falls back is reported.
      const attempt = async () => {
        if (model) { await breakerClosed(); await pace(); modelCalls++; await withRedis((r) => r.del(planKey(c.query, prior)), 0); }
        return routeRequest({ query: c.query, prior, userId: "evaluation-runner", enrolled: set.enrolled });
      };
      let routed = await attempt();
      for (let retry = 0; model && retry < 2 && routed.kind === "resolved" && routed.resolution.source !== "model" && refused(routed.resolution); retry++) {
        retries++; await sleep(5000); routed = await attempt();
      }
      ms = routed.ms;
      if (routed.kind === "navigate") got = { status: "navigate", intents: [], slots: null, href: routed.href };
      else if (routed.kind === "day") got = { status: "day", intents: [], slots: { date: routed.day.date } };
      else if (routed.kind === "teacher") got = { status: "teacher", intents: [], slots: null, found: routed.found?.code ?? null };
      else if (routed.kind === "enrolment") got = { status: "enrolment", intents: [], slots: null, found: routed.found?.code ?? null };
      else {
        const r = routed.resolution;
        if (model && r.source !== "model") {
          // No provider error and no AI note: the resolver settled it without the model (for example a follow-up).
          const why = r.providerError ?? r.notes.find((n) => n.startsWith("AI")) ?? "decided without the model";
          if (why !== "decided without the model") modelErrors++;
          fallbackReasons[why] = (fallbackReasons[why] ?? 0) + 1;
        }
        model = r.source === "model";
        got = { status: r.status === "supported" ? "compose" : r.status, intents: r.slots.intents, slots: r.slots as unknown as Record<string, unknown>, choices: r.choices, source: r.source };
      }
    }
    const iok = intentOk(c.expect, got);
    const misses = iok && got.status === "compose" ? slotMisses(c.expect, got) : (c.expect.slots ? Object.keys(c.expect.slots) : []);
    rows.push({ id: c.id, category: c.category, query: c.query, ok: iok && !misses.length, intentOk: iok, slotMisses: misses, ms, model, expect: c.expect, got });
    process.stdout.write(`${iok && !misses.length ? "." : "x"}`);
  }
  process.stdout.write("\n");

  const slotCases = rows.filter((r) => r.expect.slots);
  const categories = [...new Set(rows.map((r) => r.category))];
  const ms = rows.map((r) => r.ms), modelMs = rows.filter((r) => r.model).map((r) => r.ms);
  const summary = {
    mode, ranAt: new Date().toISOString(), set: { frozen: set.frozen, cases: rows.length },
    model: mode === "rules" ? null : process.env.LLM_MODEL || "openai/gpt-oss-20b",
    intentAccuracy: pct(rows.filter((r) => r.intentOk).length, rows.length),
    slotAccuracy: pct(slotCases.filter((r) => r.intentOk && !r.slotMisses.length).length, slotCases.length), slotCases: slotCases.length,
    caseAccuracy: pct(rows.filter((r) => r.ok).length, rows.length),
    byCategory: Object.fromEntries(categories.map((k) => { const rs = rows.filter((r) => r.category === k); return [k, { n: rs.length, correct: rs.filter((r) => r.ok).length }]; })),
    latencyMs: { p50: quantile(ms, 0.5), p95: quantile(ms, 0.95), max: quantile(ms, 1), modelP50: quantile(modelMs, 0.5), modelP95: quantile(modelMs, 0.95) },
    modelCalls, modelErrors, breakerWaits, retries, fallbackReasons,
    failures: rows.filter((r) => !r.ok).map((r) => ({ id: r.id, category: r.category, query: r.query, expected: r.expect, got: { status: r.got.status, source: r.got.source, intents: r.got.intents, href: r.got.href, found: r.got.found, choices: r.got.choices, slotMisses: r.slotMisses } })),
  };

  if (check || writeBaseline) {
    const passing = rows.filter((r) => r.ok).map((r) => r.id);
    const current = { set: summary.set, intentAccuracy: summary.intentAccuracy, caseAccuracy: summary.caseAccuracy, slotAccuracy: summary.slotAccuracy, passing };
    if (writeBaseline) {
      writeFileSync(BASELINE, JSON.stringify({ schemaVersion: 1, recordedAt: summary.ranAt, tolerancePoints: TOLERANCE, ...current }, null, 2) + "\n");
      console.log(`Baseline written: intent ${current.intentAccuracy}% · cases ${current.caseAccuracy}% · ${passing.length} passing cases`);
      process.exit(0);
    }
    const base = JSON.parse(readFileSync(BASELINE, "utf8")) as typeof current;
    const regressed = base.passing.filter((id) => !passing.includes(id));
    const fixed = passing.filter((id) => !base.passing.includes(id));
    const drops = (["intentAccuracy", "caseAccuracy"] as const).filter((k) => (current[k] ?? 0) < (base[k] ?? 0) - TOLERANCE);
    console.log(`Rules-only accuracy: intent ${current.intentAccuracy}% (baseline ${base.intentAccuracy}%) · cases ${current.caseAccuracy}% (baseline ${base.caseAccuracy}%)`);
    if (fixed.length) console.log(`  now passing: ${fixed.join(", ")}`);
    for (const id of regressed) { const f = summary.failures.find((x) => x.id === id); console.log(`  ✗ regressed ${id} ${JSON.stringify(f?.query)} → ${f?.got.status} ${f?.got.intents.join("+") ?? ""}`); }
    if (drops.length) { console.error(`Accuracy fell more than ${TOLERANCE} points below the baseline (${drops.join(", ")}).`); process.exit(1); }
    console.log("Accuracy gate passed.");
    process.exit(0);
  }

  mkdirSync("fixtures/evaluation/results", { recursive: true });
  const latestPath = setName === "messy" ? "fixtures/evaluation/results/messy-latest.json" : "fixtures/evaluation/results/latest.json";
  const latest = existsSync(latestPath) ? JSON.parse(readFileSync(latestPath, "utf8")) : { schemaVersion: 1, modes: {} };
  latest.modes[mode] = summary;
  writeFileSync(latestPath, JSON.stringify(latest, null, 2) + "\n");
  // Every run is kept (without its failure list), so run-to-run variation of the model stays visible.
  const historyPath = setName === "messy" ? "fixtures/evaluation/results/messy-history.json" : "fixtures/evaluation/results/history.json";
  const history = existsSync(historyPath) ? JSON.parse(readFileSync(historyPath, "utf8")) : { schemaVersion: 1, runs: [] };
  const brief = Object.fromEntries(Object.entries(summary).filter(([k]) => k !== "failures"));
  history.runs.push(brief);
  writeFileSync(historyPath, JSON.stringify(history, null, 2) + "\n");
  console.log(`${mode}: intent ${summary.intentAccuracy}% · slots ${summary.slotAccuracy}% (${summary.slotCases}) · cases ${summary.caseAccuracy}% · p50 ${summary.latencyMs.p50} ms · p95 ${summary.latencyMs.p95} ms · model calls ${modelCalls}${modelErrors ? ` (${modelErrors} fell back or failed)` : ""} · breaker waits ${breakerWaits} · retries ${retries}`);
  for (const [k, v] of Object.entries(summary.byCategory)) console.log(`  ${k.padEnd(13)} ${v.correct}/${v.n}`);
  for (const f of summary.failures) console.log(`  ✗ ${f.id} ${JSON.stringify(f.query)} → ${f.got.status}${f.got.intents.length ? " " + f.got.intents.join("+") : ""}${f.got.slotMisses.length ? " slots:" + f.got.slotMisses.join(",") : ""}`);
  process.exit(0);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
