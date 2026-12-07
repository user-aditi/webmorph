// Learning-curve simulation (document 32 A3, CLAIMS.md C19). Simulated students with a known habit use the real
// composition (src/morph/engine/compose.ts) and the real learned-preference arithmetic
// (src/morph/engine/learning.ts). It measures where the step each student actually uses ends up, session by
// session, with learning on and off. A SIMULATION: no real students, and their behaviour is the stated model below.
//
//   npx tsx scripts/simulate-adaptation.ts            full run, writes fixtures/evaluation/results/adaptation.json
//   npx tsx scripts/simulate-adaptation.ts --check    short run, writes nothing, fails if learning stops helping
//
// Student model (passive: never pins, hides or reorders, which would be explicit and instant):
// - one composed view of their objective every 2 days, with no live urgency (records held neutral);
// - opens the step they need ("wanted") with probability 0.9, and each other shown step with probability 0.1;
// - rates the view half the time: helpful when the wanted step is in the first two places, otherwise "not quite";
// - in the "changes mind" scenario the wanted step switches to another at session 16.
import { writeFileSync } from "node:fs";
import { composeWith, WEIGHTS, type Weights } from "../src/morph/engine/compose";
import { learnedWeights, NUDGE, type Evidence } from "../src/morph/engine/learning";
import { studentCatalog } from "../src/morph/compose";
import { defaultSlots, intentIds, intents, type IntentId, type StepId } from "../src/morph/catalog";

const check = process.argv.includes("--check");
const SESSIONS = 30, SWITCH_AT = 15, DAY = 86400000;
const start = Date.UTC(2026, 6, 1);

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

type Setting = { name: string; learn: boolean; halfLifeDays: number; weights: Weights };
const PREVIOUS: Weights = { relevance: 0.45, workflow: 0.25, urgency: 0.15, preference: 0.1, device: 0.05 }; // before E-110
const settings: Setting[] = [
  { name: "no learning", learn: false, halfLifeDays: 14, weights: WEIGHTS },
  { name: "learning, fading (shipped)", learn: true, halfLifeDays: 14, weights: WEIGHTS },
  { name: "learning, no fading", learn: true, halfLifeDays: Infinity, weights: WEIGHTS },
  { name: "learning, fading, previous preference weight 0.10", learn: true, halfLifeDays: 14, weights: PREVIOUS },
];

// Students: every objective with a workflow of 3+ steps, each non-leading step as the habit, several seeds each.
type Student = { intent: IntentId; wanted: StepId; later: StepId; seed: number };
const students: Student[] = [];
const seeds = check ? 2 : 12;
for (const intent of intentIds) {
  const flow = intents[intent].workflow.map((w) => w.step);
  if (flow.length < 3) continue;
  const candidates = flow.slice(1);
  candidates.forEach((wanted, i) => {
    const later = candidates[(i + 1) % candidates.length];
    for (let s = 0; s < seeds; s++) students.push({ intent, wanted, later, seed: 1000 * students.length + s });
  });
}

/** Position (1 = first) of a step in the composed view, or the view length + 1 when it is left out. */
function run(student: Student, setting: Setting, changesMind: boolean) {
  const random = rng(student.seed);
  const evidence: Evidence<IntentId, StepId>[] = [];
  const positions: number[] = [];
  for (let session = 0; session < SESSIONS; session++) {
    const now = start + session * 2 * DAY;
    const wanted = changesMind && session >= SWITCH_AT ? student.later : student.wanted;
    const weight = setting.learn ? learnedWeights(evidence, student.intent, now, setting.halfLifeDays) : {};
    const layout = composeWith(studentCatalog, { ...defaultSlots, intents: [student.intent] }, {}, { pinned: [], hidden: [], weight }, "desktop", [], setting.weights);
    const shown = layout.steps.map((s) => s.id);
    const at = shown.indexOf(wanted);
    positions.push(at < 0 ? shown.length + 1 : at + 1);
    for (const step of shown) {
      if (random() < (step === wanted ? 0.9 : 0.1)) evidence.push({ intent: student.intent, step, delta: NUDGE.used, at: now });
    }
    if (random() < 0.5) {
      const helpful = at >= 0 && at <= 1;
      for (const step of shown) evidence.push({ intent: student.intent, step, delta: helpful ? NUDGE.helpful : NUDGE.notHelpful, at: now });
    }
  }
  return positions;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const round = (n: number) => Math.round(n * 100) / 100;

const result: Record<string, unknown> = {
  schemaVersion: 1, ranAt: new Date().toISOString(), simulated: true,
  model: "passive students; one view every 2 days; open the needed step 90 %, others 10 %; rate half the time; neutral records",
  students: students.length, sessions: SESSIONS, switchAt: SWITCH_AT + 1, scenarios: {} as Record<string, unknown>,
};
const summary: string[] = [];
for (const [scenario, changesMind] of [["steady habit", false], ["changes mind at session 16", true]] as const) {
  const rows: Record<string, unknown> = {};
  for (const setting of settings) {
    const all = students.map((s) => run(s, setting, changesMind));
    const curve = Array.from({ length: SESSIONS }, (_, i) => round(mean(all.map((p) => p[i]))));
    const window = changesMind ? [SWITCH_AT, SESSIONS] : [0, SESSIONS];
    const improved = all.filter((p) => p[window[1] - 1] < p[window[0]]).length;
    const topTwo = all.filter((p) => p[window[1] - 1] <= 2).length;
    rows[setting.name] = {
      weights: setting.weights, halfLifeDays: Number.isFinite(setting.halfLifeDays) ? setting.halfLifeDays : null, curve,
      firstSession: curve[window[0]], lastSession: curve[window[1] - 1],
      studentsImproved: round((improved / all.length) * 100), wantedInTopTwo: round((topTwo / all.length) * 100),
    };
    summary.push(`${scenario.padEnd(27)} ${setting.name.padEnd(42)} position ${curve[window[0]]} → ${curve[window[1] - 1]} · improved ${round((improved / all.length) * 100)} % · in top two ${round((topTwo / all.length) * 100)} %`);
  }
  (result.scenarios as Record<string, unknown>)[scenario] = rows;
}
console.log(`${students.length} simulated students, ${SESSIONS} sessions each`);
for (const line of summary) console.log(line);

const steady = (result.scenarios as Record<string, Record<string, { lastSession: number; studentsImproved: number }>>)["steady habit"];
const shipped = steady["learning, fading (shipped)"], none = steady["no learning"];
const changed = (result.scenarios as Record<string, Record<string, { lastSession: number }>>)["changes mind at session 16"];

if (check) {
  const problems: string[] = [];
  if (!(shipped.lastSession < none.lastSession)) problems.push("learning no longer moves the used step up compared with no learning");
  if (!(changed["learning, fading (shipped)"].lastSession <= changed["learning, no fading"].lastSession)) problems.push("fading no longer adapts at least as well as no fading after a change of mind");
  if (problems.length) { console.error("adapt:check failed: " + problems.join("; ")); process.exit(1); }
  console.log("adapt:check passed.");
} else {
  writeFileSync("fixtures/evaluation/results/adaptation.json", JSON.stringify(result, null, 2) + "\n");
  console.log("Written fixtures/evaluation/results/adaptation.json");
}
