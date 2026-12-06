import type { Metadata } from "next";
import Link from "next/link";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { requirePortalRole } from "../../../../../services/portal-session";
import { intents, type IntentId } from "../../../../../morph/catalog";
import { wilsonFromPercent } from "../../../../../morph/evaluation-stats";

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

async function readResults(): Promise<Partial<Record<Summary["mode"], Summary>>> {
  try { return JSON.parse(await readFile(path.join(process.cwd(), "fixtures/evaluation/results/latest.json"), "utf8")).modes ?? {}; }
  catch { return {}; }
}

/** The latest held-out evaluation, as the runner wrote it. Nothing here is computed from student records. */
export default async function EvaluationPage() {
  await requirePortalRole("student", "/portal/student/morph/evaluation");
  const [results, history] = await Promise.all([readResults(), readHistory()]);
  const ran = modes.filter((m) => results[m.id]);
  const any = ran.length ? results[ran[0].id]! : null;
  const categories = any ? Object.keys(any.byCategory) : [];
  const shown = results.combined ?? results.rules ?? results.model;

  return <>
    <header className="page-heading"><div><h1>How well Morph understands</h1></div>{any && <span className="heading-term">{any.set.cases} held-out requests · frozen {any.set.frozen}</span>}</header>
    {!any ? <p className="empty-state">No evaluation has been run yet. Run <code>npx tsx scripts/evaluate-intent.ts --mode rules</code>.</p> : <>
      <div className="data-table-wrap" role="region" aria-label="Accuracy by mode" tabIndex={0}><table className="plain-table eval-table">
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

      <section className="eval-section" aria-labelledby="eval-cat">
        <h2 id="eval-cat" className="section-title">By kind of request</h2>
        <div className="data-table-wrap" role="region" aria-label="Accuracy by kind of request" tabIndex={0}><table className="plain-table eval-table">
          <thead><tr><th>Kind</th>{ran.map((m) => <th key={m.id} className="num">{m.label}</th>)}</tr></thead>
          <tbody>{categories.map((c) => <tr key={c}><td>{categoryLabel[c] ?? c}</td>{ran.map((m) => { const v = results[m.id]!.byCategory[c]; return <td key={m.id} className="num">{v ? `${v.correct} / ${v.n}` : "—"}</td>; })}</tr>)}</tbody>
        </table></div>
      </section>

      {history.length > 1 && <section className="eval-section" aria-labelledby="eval-runs">
        <h2 id="eval-runs" className="section-title">Every run</h2>
        <p className="muted">The model does not answer identically each time, so runs of the same set differ by a few requests. All runs are kept.</p>
        <div className="data-table-wrap" role="region" aria-label="Every run" tabIndex={0}><table className="plain-table eval-table">
          <thead><tr><th>Run</th><th>Mode</th><th className="num">Objective right</th><th className="num">Details right</th><th className="num">Fully right</th><th>Model calls</th></tr></thead>
          <tbody>{[...history].reverse().map((h) => <tr key={h.mode + h.ranAt}>
            <td>{when(h.ranAt)}{h.note && <small>{h.note}</small>}</td>
            <td>{modes.find((m) => m.id === h.mode)?.label ?? h.mode}</td>
            <td className="num">{percent(h.intentAccuracy)}</td>
            <td className="num">{percent(h.slotAccuracy)}</td>
            <td className="num">{percent(h.caseAccuracy)}</td>
            <td>{h.modelCalls ? `${h.modelCalls}${h.modelErrors ? `, ${h.modelErrors} fell back` : ""}${h.retries ? `, ${h.retries} retried` : ""}` : "None"}</td>
          </tr>)}</tbody>
        </table></div>
      </section>}

      {shown && shown.failures.length > 0 && <section className="eval-section" aria-labelledby="eval-miss">
        <h2 id="eval-miss" className="section-title">What it got wrong · {modes.find((m) => m.id === shown.mode)!.label.toLowerCase()}</h2>
        <details className="eval-misses"><summary>{shown.failures.length} of {shown.set.cases} requests</summary>
          <div className="data-table-wrap" role="region" aria-label="Misses" tabIndex={0}><table className="plain-table">
            <thead><tr><th>Request</th><th>Expected</th><th>Got</th></tr></thead>
            <tbody>{shown.failures.map((f) => <tr key={f.id}><td><q>{f.query}</q><small>{f.id} · {categoryLabel[f.category] ?? f.category}</small></td><td>{describe(f.expected)}</td><td>{describeGot(f.got)}</td></tr>)}</tbody>
          </table></div>
        </details>
      </section>}
    </>}

    <section className="eval-section eval-method" aria-labelledby="eval-how">
      <h2 id="eval-how" className="section-title">How this is measured</h2>
      <ul>
        <li>120 English requests, labelled with the expected objective and key details, in <code>fixtures/evaluation/held-out.json</code>: paraphrases, typos, several objectives at once, follow-ups, single tasks, questions, page names, enrolment questions, out-of-scope requests and ambiguous ones.</li>
        <li>The set was written after the rules and frozen. The rules are not changed to fix its misses; misses are listed above instead. The same author wrote the rules and the set, and the ambiguous requests were written alongside the rule that asks which objective you mean, so those are not held-out for it.</li>
        <li>With about 120 requests, one figure is uncertain by several points: the 95 % range beside each objective score is a Wilson interval. Differences smaller than that range are not evidence of a change.</li>
        <li>Model calls are paced under both the provider budget and the per-student model limit. A call the provider turns away (rate limit, budget, outage) is retried up to twice; a bad answer is not retried. Calls that still fall back to the rules are counted in the table.</li>
        <li>Requests go through the same routing as the search bar. Model calls skip the plan cache, so times are real. Only the request text is sent to the model, never your records.</li>
        <li>“Objective right” checks the objective (or page, refusal, or yes/no). “Details right” checks values such as the time window, target percentage, subject, text size and hidden steps, on requests that state them.</li>
      </ul>
      <p className="reference-note">Rerun with <code>npx tsx scripts/evaluate-intent.ts --mode rules|combined|model</code>. <Link href="/portal/student/morph">Back to the workspace</Link></p>
    </section>
  </>;
}
