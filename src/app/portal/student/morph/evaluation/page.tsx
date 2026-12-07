import type { Metadata } from "next";
import Link from "next/link";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { requirePortalRole } from "../../../../../services/portal-session";
import { intents, type IntentId } from "../../../../../morph/catalog";
import { wilsonFromPercent } from "../../../../../morph/evaluation-stats";
import { readOps } from "../../../../../morph/server/ops";
import { aiStatus } from "../../../../../morph/server/ai-status";
import { CountUp } from "../../../../../components/ui/count-up";
import { TabBoard } from "../../../../../components/ui/tab-board";
import { chartScenarios, frame, linePath, scales, type Adaptation } from "../../../../../morph/learning-chart";

export const metadata: Metadata = { title: "How well Morph understands" };

type Expect = { status: string; primary?: string; primaryAny?: string[]; include?: string[]; slots?: Record<string, unknown>; found?: string | null; href?: string };
type Failure = { id: string; category: string; query: string; expected: Expect; got: { status: string; intents: string[]; href?: string; found?: string | null; choices?: string[]; slotMisses: string[] } };
type Summary = {
  mode: "rules" | "combined" | "model"; ranAt: string; set: { frozen: string; cases: number }; model: string | null;
  intentAccuracy: number | null; slotAccuracy: number | null; slotCases: number; caseAccuracy: number | null;
  byCategory: Record<string, { n: number; correct: number }>;
  latencyMs: { p50: number | null; p95: number | null; modelP50: number | null; modelP95: number | null };
  modelCalls: number; modelErrors: number; retries?: number; failures: Failure[];
};
type Run = Omit<Summary, "failures"> & { note?: string };

const modes = [
  { id: "rules", label: "Rules only", note: "No model. What runs when the AI interpreter is off or offline." },
  { id: "combined", label: "Rules, then the AI model", note: "What the app does: rules first, the model only where the rules defer." },
  { id: "model", label: "AI model alone", note: "The model on every interpretation request, without rules. Page names and enrolment questions are excluded." },
] as const;
const categoryLabel: Record<string, string> = {
  paraphrase: "Paraphrases", typo: "Typos", multi: "Several objectives", "follow-up": "Follow-ups", task: "Single tasks", question: "Questions",
  navigation: "Page names", enrolment: "Enrolment", "out-of-scope": "Out of scope", ambiguous: "Ambiguous", presentation: "Presentation and urgency",
};
const name = (id: string) => intents[id as IntentId]?.label ?? id;
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const percent = (n: number | null) => (n === null ? "—" : `${n}%`);

function describe(e: Expect) {
  if (e.status === "navigate") return `Open ${e.href}`;
  if (e.status === "enrolment") return e.found ? `Yes, ${e.found}` : "No, not enrolled";
  if (e.status === "unsupported") return "Refuse";
  if (e.status === "clarify") return "Ask which objective";
  const head = e.primary ? name(e.primary) : (e.primaryAny ?? []).map(name).join(" or ");
  const plus = (e.include ?? []).filter((i) => i !== e.primary).map(name);
  const slots = Object.entries(e.slots ?? {}).map(([k, v]) => `${k} ${Array.isArray(v) ? v.join(", ") : String(v)}`);
  return [head, plus.length ? `with ${plus.join(", ")}` : "", slots.length ? `(${slots.join("; ")})` : ""].filter(Boolean).join(" ");
}
function describeGot(g: Failure["got"]) {
  if (g.status === "navigate") return `Opened ${g.href}`;
  if (g.status === "enrolment") return g.found ? `Yes, ${g.found}` : "No, not enrolled";
  if (g.status === "unsupported") return "Refused";
  if (g.status === "clarify") return `Asked${g.choices?.length ? `: ${g.choices.map(name).join(", ")}` : ""}`;
  if (g.status.startsWith("error")) return "Provider error";
  return `${g.intents.map(name).join(" + ") || "Nothing"}${g.slotMisses.length ? ` · wrong ${g.slotMisses.join(", ")}` : ""}`;
}

const range = (percent: number | null, n: number) => { const w = wilsonFromPercent(percent, n); return w ? `95 % range ${w.low}–${w.high}%` : null; };

async function readHistory(): Promise<Run[]> {
  try { return (JSON.parse(await readFile(path.join(process.cwd(), "fixtures/evaluation/results/history.json"), "utf8")).runs ?? []) as Run[]; }
  catch { return []; }
}

async function readAdaptation(): Promise<Adaptation | null> {
  try { return JSON.parse(await readFile(path.join(process.cwd(), "fixtures/evaluation/results/adaptation.json"), "utf8")) as Adaptation; }
  catch { return null; }
}

async function readResults(): Promise<Partial<Record<Summary["mode"], Summary>>> {
  try { return JSON.parse(await readFile(path.join(process.cwd(), "fixtures/evaluation/results/latest.json"), "utf8")).modes ?? {}; }
  catch { return {}; }
}

/** The latest held-out evaluation, as the runner wrote it. Nothing here is computed from student records. */
export default async function EvaluationPage() {
  await requirePortalRole("student", "/portal/student/morph/evaluation");
  const [results, history, ops, ai, adaptation] = await Promise.all([readResults(), readHistory(), readOps(), aiStatus(), readAdaptation()]);
  const ran = modes.filter((m) => results[m.id]);
  const any = ran.length ? results[ran[0].id]! : null;
  const categories = any ? Object.keys(any.byCategory) : [];
  const shown = results.combined ?? results.rules ?? results.model;

  const best = shown ? wilsonFromPercent(shown.intentAccuracy, shown.set.cases) : null;
  return <div className="eval-report">
    <header className="eval-head">
      <h1 className="reveal-lines"><span><span>How well Morph</span></span>{" "}<span style={{ "--i": 1 } as React.CSSProperties}><span><em>understands</em></span></span></h1>
      {any && <p className="morph-summary">{any.set.cases} held-out requests, written after the rules and frozen on {any.set.frozen}. Run on demand; nothing here comes from student records.</p>}
    </header>
    {!any ? <p className="empty-state">No evaluation has been run yet. Run <code>npx tsx scripts/evaluate-intent.ts --mode rules</code>.</p> : <TabBoard className="eval-board" label="Show on this page" tabs={[["result", "Result"], ["kinds", "Kinds"], ["learning", "Learning"], ["live", "Live"], ["runs", "Runs"], ["method", "Method"]]}>
      <section className="eval-result" data-panel="result" aria-labelledby="eval-main">
        <div className="eval-main">
          <h2 id="eval-main" className="eyebrow">{shown ? modes.find((m) => m.id === shown.mode)!.label : "Result"}</h2>
          <p className="eval-figure"><CountUp value={percent(shown?.intentAccuracy ?? null)}/></p>
          <p className="muted">of requests get the right objective{best ? `; 95 % range ${best.low}–${best.high}%` : ""}.</p>
        </div>
        <ul className="eval-bars" aria-label="Objective right, by mode">{modes.map((m) => { const r = results[m.id], w = r ? wilsonFromPercent(r.intentAccuracy, r.set.cases) : null; return <li key={m.id} data-mode={m.id}>
          <span className="eval-bar-label">{m.label}</span>
          <span className="eval-bar" aria-hidden="true">{r?.intentAccuracy != null && <><i style={{ "--v": r.intentAccuracy / 100 } as React.CSSProperties}/>{w && <s style={{ left: `${w.low}%`, width: `${w.high - w.low}%` }}/>}</>}</span>
          <b>{r ? percent(r.intentAccuracy) : "Not run"}</b>
        </li>; })}</ul>
        <div className="data-table-wrap eval-modes" role="region" aria-label="Accuracy by mode" tabIndex={0}><table className="plain-table eval-table">
          <thead><tr><th>Mode</th><th className="num">Objective right</th><th className="num">Details right</th><th className="num">Fully right</th><th className="num">Median time</th><th className="num">95th percentile</th><th>Run</th></tr></thead>
          <tbody>{modes.map((m) => { const r = results[m.id]; return <tr key={m.id}>
            <td><strong>{m.label}</strong><small>{m.note}{r?.model ? ` Model: ${r.model}.` : ""}</small></td>
            {r ? <>
              <td className="num"><b className="eval-big">{percent(r.intentAccuracy)}</b><small>{range(r.intentAccuracy, r.set.cases)}</small></td>
              <td className="num">{percent(r.slotAccuracy)}<small>{r.slotCases} with details</small></td>
              <td className="num">{percent(r.caseAccuracy)}<small>of {r.set.cases}</small></td>
              <td className="num">{r.latencyMs.p50} ms{r.modelCalls ? <small>model {r.latencyMs.modelP50} ms</small> : null}</td>
              <td className="num">{r.latencyMs.p95} ms{r.modelCalls ? <small>model {r.latencyMs.modelP95} ms</small> : null}</td>
              <td>{when(r.ranAt)}<small>{r.modelCalls} model calls{r.retries ? `, ${r.retries} retried after a provider refusal` : ""}{r.modelErrors ? `, ${r.modelErrors} fell back to rules` : ""}</small></td>
            </> : <td colSpan={6}><span className="muted">Not run yet</span></td>}
          </tr>; })}</tbody>
        </table></div>
      </section>

      <section className="eval-section eval-kinds" data-panel="kinds" aria-labelledby="eval-cat">
        <h2 id="eval-cat" className="section-title">By kind of request</h2>
        <div className="data-table-wrap" role="region" aria-label="Accuracy by kind of request" tabIndex={0}><table className="plain-table eval-table dot-grid">
          <thead><tr><th>Kind</th>{ran.map((m) => <th key={m.id} className="num">{m.label}</th>)}</tr></thead>
          <tbody>{categories.map((c) => <tr key={c}><td>{categoryLabel[c] ?? c}</td>{ran.map((m) => { const v = results[m.id]!.byCategory[c]; const f = v && v.n ? v.correct / v.n : 0; return <td key={m.id} className="num">{v ? <><span className="kind-dot" data-level={f === 1 ? "all" : f >= 0.75 ? "most" : f >= 0.5 ? "half" : "few"} style={{ "--v": f } as React.CSSProperties} aria-hidden="true"/>{v.correct} / {v.n}</> : "—"}</td>; })}</tr>)}</tbody>
        </table></div>
      </section>

      {adaptation && <div className="eval-learning" data-panel="learning"><LearningChart a={adaptation}/></div>}

      <div className="eval-trio">
        <div data-panel="live"><OpsPanel ops={ops} ai={ai}/></div>
        {history.length > 1 && <section className="eval-section" data-panel="runs" aria-labelledby="eval-runs">
          <h2 id="eval-runs" className="section-title">Every run</h2>
          <p className="muted">The model does not answer identically each time, so runs of the same set differ by a few requests. All runs are kept.</p>
          <div className="run-scroll" tabIndex={0}><ol className="run-timeline">{[...history].reverse().map((h) => <li key={h.mode + h.ranAt} data-mode={h.mode}>
            <span className="run-when">{when(h.ranAt)}</span>
            <span className="run-what"><b>{percent(h.intentAccuracy)}</b> {modes.find((m) => m.id === h.mode)?.label ?? h.mode}<small>details {percent(h.slotAccuracy)} · fully right {percent(h.caseAccuracy)} · {h.modelCalls ? `${h.modelCalls} model calls${h.modelErrors ? `, ${h.modelErrors} fell back` : ""}${h.retries ? `, ${h.retries} retried` : ""}` : "no model calls"}</small>{h.note && <small className="run-note">{h.note}</small>}</span>
          </li>)}</ol></div>
        </section>}
        {shown && shown.failures.length > 0 && <section className="eval-section" data-panel="runs" aria-labelledby="eval-miss">
          <h2 id="eval-miss" className="section-title">What it got wrong</h2>
          <p className="muted">{modes.find((m) => m.id === shown.mode)!.label}: {shown.failures.length} of {shown.set.cases} requests.</p>
          <ul className="miss-list">{shown.failures.map((f) => <li key={f.id}><details>
            <summary><q>{f.query}</q><small>{categoryLabel[f.category] ?? f.category}</small></summary>
            <dl><div><dt>Expected</dt><dd>{describe(f.expected)}</dd></div><div><dt>Got</dt><dd>{describeGot(f.got)}</dd></div><div><dt>Case</dt><dd>{f.id}</dd></div></dl>
          </details></li>)}</ul>
        </section>}
      </div>

      <section className="eval-section eval-method" data-panel="method" aria-labelledby="eval-how">
        <h2 id="eval-how" className="section-title">How this is measured</h2>
        <ul>
          <li>120 English requests, labelled with the expected objective and key details, in <code>fixtures/evaluation/held-out.json</code>: paraphrases, typos, several objectives at once, follow-ups, single tasks, questions, page names, enrolment questions, out-of-scope requests and ambiguous ones.</li>
          <li>The set was written after the rules and frozen. The rules are not changed to fix its misses; misses are listed above instead. The same author wrote the rules and the set, and the ambiguous requests were written alongside the rule that asks which objective you mean, so those are not held-out for it.</li>
          <li>With about 120 requests, one figure is uncertain by several points: the 95 % range beside each objective score is a Wilson interval, drawn as the band on each bar. Differences smaller than that range are not evidence of a change.</li>
          <li>Model calls are paced under both the provider budget and the per-student model limit. A call the provider turns away (rate limit, budget, outage) is retried up to twice; a bad answer is not retried. Calls that still fall back to the rules are counted in the table.</li>
          <li>Requests go through the same routing as the search bar. Model calls skip the plan cache, so times are real. Only the request text is sent to the model, never your records.</li>
          <li>“Objective right” checks the objective (or page, refusal, or yes/no). “Details right” checks values such as the time window, target percentage, subject, text size and hidden steps, on requests that state them.</li>
        </ul>
        <p className="reference-note">Rerun with <code>npx tsx scripts/evaluate-intent.ts --mode rules|combined|model</code>. <Link href="/portal/student">Back to the workspace</Link></p>
      </section>
    </TabBoard>}
  </div>;
}

const dailyBudget = () => { const n = Number(process.env.LLM_REQUESTS_PER_DAY || 100); return Number.isInteger(n) && n > 0 ? n : 100; };
const breakerLabel = { on: "On: the model is called where the rules defer", offline: "Paused: the provider failed or timed out, so the rules answer for two minutes", off: "Off: no AI key on this server, so the rules answer every request" } as const;

/** Live counts for the AI layer on this server (document 32 F3). Counts only, never request text or who asked. */
function OpsPanel({ ops, ai }: { ops: Awaited<ReturnType<typeof readOps>>; ai: Awaited<ReturnType<typeof aiStatus>> }) {
  const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
  return <section className="eval-section" aria-labelledby="eval-ops" data-ops>
    <h2 id="eval-ops" className="section-title">The AI layer on this server · last 24 hours</h2>
    <p className="muted">Counted as requests are interpreted: counts and times only, never what was asked or by whom. Requests from the evaluation above are not counted.</p>
    {!ops ? <p className="empty-state">Counts need Redis, which this server cannot reach right now. Pages and the rules work without it.</p> :
      <dl className="ops-grid">
        <div><dt>Requests interpreted</dt><dd>{ops.requests}</dd></div>
        <div><dt>Answered by the rules</dt><dd>{ops.byOutcome.rules + ops.byOutcome["follow-up"]}<small>{ops.byOutcome["follow-up"]} of them follow-ups</small></dd></div>
        <div><dt>Model calls</dt><dd>{ops.modelCalls}<small>daily provider budget {dailyBudget()}</small></dd></div>
        <div><dt>From the plan cache</dt><dd>{ops.byOutcome.cache}<small>{pct(ops.cacheHitRate)} of AI-interpreted requests</small></dd></div>
        <div><dt>Average model time</dt><dd>{ops.modelAvgMs === null ? "—" : `${ops.modelAvgMs} ms`}</dd></div>
        <div><dt>Rules stood in for the model</dt><dd>{ops.byOutcome.fallback}<small>breaker, limits or a provider error</small></dd></div>
      </dl>}
    {ops?.phases && <p className="muted ops-phases">Server time per composed view, averaged over {ops.phases.views}: reading your records {ops.phases.recordsMs} ms · interpreting {ops.phases.interpretMs} ms · composing {ops.phases.composeMs} ms. Steps then stream in as each one’s data arrives.</p>}
    <p className="ops-breaker" data-state={ai}><b>AI interpreter now:</b> {breakerLabel[ai]}.</p>
  </section>;
}

const variantStyle: Record<string, { className: string; label: string }> = {
  "no learning": { className: "lc-none", label: "No learning" },
  "learning, no fading": { className: "lc-nofade", label: "Learning, old ratings kept" },
  "learning, fading (shipped)": { className: "lc-shipped", label: "Learning, old ratings fade (shipped)" },
};

/** The wanted step's position per session for simulated students (document 32 A3), drawn from the results file. */
function LearningChart({ a }: { a: Adaptation }) {
  const scenarios = chartScenarios(a);
  const { x, y } = scales(frame, a.sessions);
  const plot = { left: frame.pad.left, right: frame.width - frame.pad.right, top: frame.pad.top, bottom: frame.height - frame.pad.bottom };
  return <section className="eval-section" aria-labelledby="eval-learn" data-learning>
    <h2 id="eval-learn" className="section-title">Does it learn what you open?</h2>
    <p className="muted">{a.students} simulated students, {a.sessions} visits each, not real people: each opens the step they need nine times in ten and rates half their views. The line is the average position of that step in the view; higher is better. In the second chart the students start needing a different step at visit {a.switchAt}.</p>
    <div className="learning-charts">{scenarios.map((sc) => <figure key={sc.name} className="learning-chart" data-scenario={sc.name}>
      <figcaption>{sc.name === "steady habit" ? "Same need every visit" : `Need changes at visit ${a.switchAt}`}</figcaption>
      <svg viewBox={`0 0 ${frame.width} ${frame.height}`} role="img" aria-label={`${sc.name}: ${sc.curves.map((c) => `${variantStyle[c.label]?.label ?? c.label} from position ${c.curve[0]} to ${c.curve.at(-1)}`).join("; ")}`}>
        {[2, 2.5, 3].map((p) => <g key={p}><line className="lc-grid" x1={plot.left} x2={plot.right} y1={y(p)} y2={y(p)}/><text className="lc-axis" x={plot.left - 6} y={y(p) + 4} textAnchor="end">{p}</text></g>)}
        {[1, 10, 20, a.sessions].map((v) => <text key={v} className="lc-axis" x={x(v)} y={plot.bottom + 16} textAnchor="middle">{v}</text>)}
        {sc.name !== "steady habit" && <line className="lc-switch" x1={x(a.switchAt)} x2={x(a.switchAt)} y1={plot.top} y2={plot.bottom}/>}
        {sc.curves.map((c) => <path key={c.label} className={`lc-line ${variantStyle[c.label]?.className ?? ""}`} d={linePath(c.curve)}/>)}
      </svg>
      <ul className="lc-legend">{sc.curves.map((c) => <li key={c.label} className={variantStyle[c.label]?.className}><span aria-hidden="true"/>{variantStyle[c.label]?.label ?? c.label}<small>{Math.round(c.studentsImproved)}% of students improved · in the top two at the last visit for {Math.round(c.wantedInTopTwo)}%</small></li>)}</ul>
    </figure>)}</div>
    <p className="reference-note">Position of the wanted step (1 = first) by visit. Rerun with <code>npm run adapt:simulate</code>; the check <code>npm run adapt:check</code> fails if the shipped setting stops beating no learning.</p>
  </section>;
}
