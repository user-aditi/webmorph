// Shows that the WebMorph engine is domain-free (document 32 E1, decision E-115: README and terminal, no app page).
// The same detectWith() and composeWith() compose a payments operations console (tests/fixtures/operations-domain.ts)
// and CampusMorph's student portal. No database, no model, no records. Run: npm run engine:demo
import { composeWith } from "../src/morph/engine/compose";
import { detectWith } from "../src/morph/engine/detect";
import { operations, opsWords } from "../tests/fixtures/operations-domain";
import { compose } from "../src/morph/compose";
import { detect } from "../src/morph/detect";

type Shown = { title: string; steps: { stage: string; score: number }[] };
const show = (domain: string, q: string, layout: Shown) => {
  console.log(`\n${domain} · “${q}” → ${layout.title}`);
  layout.steps.forEach((s, i) => console.log(`  ${i + 1}. ${s.stage.padEnd(28)} score ${s.score.toFixed(3)}`));
};

console.log("WebMorph engine: one detect + compose, two domains it was not written for.");
// Live signals stand in for the domain's own records: a hot step, or an open-ended request meeting an urgent queue.
const signals: Record<string, Record<string, number>> = { "urgent: failed payments": { related_events: 0.95 }, "how are things today": { refund_queue: 0.9 } };
for (const q of ["Investigate today's failed transactions", "urgent: failed payments", "how are things today"]) {
  const slots = detectWith(opsWords, q, null).slots;
  show("Payments operations", q + (signals[q] ? `  (signals ${JSON.stringify(signals[q])})` : ""), composeWith(operations, slots, signals[q] ?? {}));
}
for (const q of ["can I skip tomorrow", "plan my week"]) show("CampusMorph student portal", q, compose(detect(q).slots));
console.log("\nSame engine code (src/morph/engine) for both. Domain catalogues: tests/fixtures/operations-domain.ts and src/morph/catalog.ts.");
