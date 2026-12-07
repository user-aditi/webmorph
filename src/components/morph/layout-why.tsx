import Link from "next/link";
import { Icon } from "../ui/icon";
import { intents, steps, type StepId } from "../../morph/catalog";
import type { Layout } from "../../morph/compose";
import { deckRule } from "./step-deck";

/** The closing disclosure of a composed view: the score behind each step, the screen rule, and what was left out with a link that restores it. */
export function LayoutWhy({ layout, device, confidence, readBy, restore, whatIf = [] }: { layout: Layout; device: string; confidence: number; readBy?: string; restore: (id: StepId) => string; whatIf?: string[] }) {
  return <details className="why-panel" id="why">
    <summary>
      <Icon name="layers" width={16} height={16}/>
      <span>Why this layout?</span>
      <small>{layout.steps.length} steps scored</small>
    </summary>
    <div className="why-body">
      {readBy && <p className="muted">Read by: {readBy}.</p>}
      <p className="muted">Each step is scored 0.40 × relevance + 0.20 × workflow position + 0.15 × urgency from your records + 0.20 × your preferences + 0.05 × device fit ({device} layout, {Math.round(confidence * 100)}% confidence). The step that answers your request comes first; the rest follow by score, except that a step never comes before one it depends on (the recovery plan after your standing, the ledger after what you owe). Pinned steps, anything that needs attention, and an order you set with the arrows are kept.</p>
      {whatIf.length > 0 && <section aria-labelledby="what-if-title" className="what-if">
        <h3 id="what-if-title" className="eyebrow">What would change this layout</h3>
        <ul>{whatIf.map((t) => <li key={t}>{t}</li>)}</ul>
        <p className="muted">Each line is the same request composed again with one cause removed.</p>
      </section>}
      <p className="muted">Screen space: {deckRule} Phones also get at most five steps, and in the deck each step opens as a glance: one figure from your records and one action, with the full step under “More”.</p>
      <p className="muted">How often the objective is read right: <Link href="/portal/student/morph/evaluation">the held-out evaluation</Link>.</p>
      <div className="data-table-wrap"><table className="plain-table"><thead><tr><th>Step</th><th>Objective</th><th className="num">Relevance</th><th className="num">Workflow</th><th className="num">Urgency</th><th className="num">Preference</th><th className="num">Device</th><th className="num">Score</th></tr></thead>
        <tbody>{layout.steps.map((s) => <tr key={s.id}><td>{steps[s.id].label}</td><td>{intents[s.intent].label}</td><td className="num">{s.factors.relevance}</td><td className="num">{s.factors.workflow}</td><td className="num">{s.factors.urgency.toFixed(2)}</td><td className="num">{s.factors.preference}</td><td className="num">{s.factors.device}</td><td className="num"><strong>{s.score.toFixed(3)}</strong>{s.pinned ? " · pinned" : ""}</td></tr>)}</tbody></table></div>
      {layout.empty.length > 0 && <div className="dropped">Left out because there is nothing in them yet: {layout.empty.map((d) => <Link key={d} className="chip" href={steps[d].source}>{steps[d].label} · {steps[d].sourceLabel}</Link>)}</div>}
      {layout.dropped.length > 0 && <div className="dropped">Left out: {layout.dropped.map((d) => <Link key={d} className="chip" href={restore(d)}>{steps[d].label}</Link>)}</div>}
    </div>
  </details>;
}
