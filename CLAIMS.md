# CampusMorph claims and their proof

Every claim CampusMorph makes in the README, deck or video is listed here once, with the test or published
measurement behind it. `npm run claims:check` checks these links: each named test exists, each figure matches its
results file, and each figure is in the README as written. CI runs the check, and runs every test it names.

Status:
- **Proven**: the proof below passes.
- **Limited**: proven as worded, but the limit says what is *not* claimed.
- **Not claimed**: planned work. It doesn't appear in the README until it has proof.

Proof lines use a fixed form so the checker can read them:
- `test <file> :: <title>`: a test with this title exists in the file. CI runs it.
- `json <file> <path> = <value>`: a published result has this value.
- `readme <text>`: the README states the figure exactly so.
- `file <path>`: the evidence file exists.
- `ci <text>`: the CI workflow runs this step.

---

## C1 · The weighted score decides the order of the composed steps
**Proven.** The step that answers the request comes first. After it, steps go in descending score order:
0.40 × relevance + 0.20 × workflow position + 0.15 × urgency from records + 0.20 × learned preference + 0.05 × device fit.
The only exceptions are a workflow's stated dependencies, pins, a saved order and the "needs attention" step.
- proof: `test tests/score-order.test.ts :: after the step that answers the request, steps are in descending score order unless a dependency holds one back`
- proof: `test tests/score-order.test.ts :: urgency from records moves a step up: overdue coursework overtakes classes in a week plan`
- proof: `test tests/score-order.test.ts :: a learned preference moves a step: a liked step rises, a disliked one falls`
- proof: `test tests/score-order.test.ts :: dependencies hold however urgent: the recovery plan never comes before standing, nor the ledger before the summary`
- proof: `test tests/score-order.test.ts :: the reported score is the published weighted sum of the reported factors`
- proof: `readme 0.40·relevance + 0.20·workflow + 0.15·urgency + 0.20·preference + 0.05·device`
- proof: `readme The step that answers the request comes first`

## C2 · Same words, different student: the records change the layout
**Proven.**
- proof: `test tests/attention.test.ts :: puts the most urgent step outside the plan first`
- proof: `test tests/attention.test.ts :: leaves the plan unchanged when nothing is urgent, and for a stated task`

## C3 · Composition is deterministic
**Proven.** The same request, records, preferences and device always give the same layout.
- proof: `test tests/morph-engine.test.ts :: is stable for equal inputs`

## C4 · Intent detection accuracy on a held-out set
**Limited.** 120 requests, objective accuracy with 95 % Wilson ranges. The set was written by the rules' author.
The rules-then-model figure is measured with the current rules; 11 of its 60 model calls fell back to the rules on a provider rate limit. The model-alone figure predates the W-086 and W-092 rules. An independent set is planned, not claimed.
- proof: `json fixtures/evaluation/results/latest.json modes.combined.intentAccuracy = 89.2`
- proof: `json fixtures/evaluation/results/latest.json modes.rules.intentAccuracy = 80.8`
- proof: `json fixtures/evaluation/results/latest.json modes.model.intentAccuracy = 83.3`
- proof: `readme **89.2 % (82–94)**`
- proof: `readme 80.8 % (95 % range 73–87)`
- proof: `readme 83.3 % (75–89)`
- proof: `test tests/e2e/morph.spec.ts :: the held-out evaluation is published in the app`
- proof: `test tests/detect-compound.test.ts :: keeps every objective a clause names, in the order asked`

## C5 · Accuracy is checked on every change
**Proven.** CI runs the rules-only evaluation and fails if intent or case accuracy falls more than 2 points below
the recorded baseline.
- proof: `ci npm run eval:check`
- proof: `json fixtures/evaluation/baseline.json intentAccuracy = 80.8`

## C6 · Ambiguous requests ask instead of guessing
**Proven.**
- proof: `test tests/e2e/morph.spec.ts :: an ambiguous request asks with choices instead of guessing`

## C7 · Real-time transformation: the view re-ranks while a follow-up is typed, and Home can rearrange while a request is typed (a setting, off by default)
**Proven.**
- proof: `test tests/e2e/morph.spec.ts :: the view re-ranks while a follow-up is typed, before Enter`
- proof: `test tests/live-preview.test.ts :: shows steps an added objective brings in`
- proof: `test tests/e2e/phase4.spec.ts :: Home rearranges while typing only when the switch is on, and Enter composes on Home`
- proof: `test tests/home-rearrange.test.ts :: puts the cards the composed request needs first, in the composed order`

## C8 · Task-specific navigation follows the student across pages
**Proven.**
- proof: `test tests/e2e/morph.spec.ts :: intent morphs the interface into an ordered workflow with sources`
- proof: `test tests/e2e/morph.spec.ts :: the header follows a workflow task across pages and returns to the same step`

## C9 · Feedback adapts later views, visibly, with undo, and fades
**Proven.** Pins, hides, a saved order, "Helpful?" and the pages a student opens from a step change later
compositions, and the view says so. Learned weights come from dated evidence that halves every 14 days.
- proof: `test tests/e2e/morph.spec.ts :: the view says what it learned from feedback, keeps it on the next visit, and undoes it`
- proof: `test tests/e2e/morph.spec.ts :: rank higher and lower change the order and it is remembered`
- proof: `test tests/learned.test.ts :: names a hidden step, when it was hidden, and offers to show it`
- proof: `test tests/learned.test.ts :: says when a step ranks higher because the student keeps opening it`
- proof: `test tests/learning.test.ts :: a habit the student dropped fades: last month's hides count for less than this week's uses`
- proof: `test tests/learning.test.ts :: a step the student keeps opening moves up in the composed view, by at most about one place`
- proof: `test tests/learning.test.ts :: with the 0.20 preference weight, notices a student keeps opening pass the task list in Today`

## C10 · Screen space changes the layout and the content
**Proven.** Deck on phones, panes on tablets, grid on desktops, measured from the page width. In the phone deck each
step with a single meaningful figure becomes a glance (one figure from the records, one action) with the full step
under "More". Tablets show full steps; there is no separate tablet variant.
- proof: `test tests/e2e/morph.spec.ts :: the same steps become a deck, two panes or a grid by screen space`
- proof: `test tests/e2e/phase3.spec.ts :: a phone gets a glance of each step, with the full step under More; wide screens get the full step`
- proof: `test tests/glance.test.ts :: recovery shows the classes needed for the lowest subject, with one action`
- proof: `test tests/glance.test.ts :: keeps the full view where one figure would mislead: another target, a simulated absence, steps without a single figure`

## C11 · Interaction history shapes Home
**Proven.**
- proof: `test tests/predict.test.ts :: leads with an exam within a week, then low attendance, overdue work and fees, each with its reason`
- proof: `test tests/e2e/morph.spec.ts :: Home continues the last task on a later visit and explains its suggestions`

## C12 · Answers are quoted from published sources, never written by the model
**Proven.**
- proof: `test tests/knowledge.test.ts :: answers a policy question with the matching extract and its source`
- proof: `test tests/knowledge.test.ts :: says honestly when nothing matches`
- proof: `test tests/e2e/morph.spec.ts :: questions get a sourced answer, an honest miss, or the student's own request status`

## C13 · The AI boundary holds under attack
**Proven.** The model sees only the request text, prior typed slots and the date. It can only return closed
slots. Nothing it returns can widen the view, the records read or what is rendered. Its rate limit fails closed.
- proof: `test tests/ai-boundary.test.ts :: 1 · a hostile model reply is rejected by the closed schema`
- proof: `test tests/ai-boundary.test.ts :: 2 · the model is sent the request and typed slots only`
- proof: `test tests/ai-boundary.test.ts :: 3 · a schema-valid reply still cannot widen the view or the records read`
- proof: `test tests/ai-boundary.test.ts :: 4 · forged view links (?v= / ?s=) are refused`
- proof: `test tests/ai-boundary.test.ts :: 6 · the model's rate limit fails closed`
- proof: `test tests/student-llm.test.ts :: calls only fixed Groq endpoint with strict schema and no private records/headers`
- proof: `test tests/e2e/morph.spec.ts :: unsupported requests are refused without composing`

## C14 · Students see only their own records
**Proven.**
- proof: `test tests/e2e/morph.spec.ts :: a non-student login cannot reach student data`
- proof: `test tests/student-access.test.ts :: does not serve any non-student role even to an authenticated student`
- proof: `test tests/student-access.test.ts :: denies expired or revoked sessions`

## C15 · Security headers and sign-in protection
**Proven.**
- proof: `test tests/e2e/security.spec.ts :: pages carry a nonce-based Content Security Policy and run without violations`
- proof: `test tests/e2e/security.spec.ts :: repeated wrong passwords lock that account for a while, whatever the address`
- proof: `ci npm audit --omit=dev --audit-level=high`

## C16 · Accessibility
**Limited.** Automated axe checks and a keyboard-only journey pass, and every composed layout is announced in a polite
live region. A manual screen-reader pass has not been done and isn't claimed.
- proof: `test tests/e2e/a11y.spec.ts :: every student page has no serious accessibility violations`
- proof: `test tests/e2e/a11y.spec.ts :: a whole request can be done with the keyboard alone`
- proof: `test tests/e2e/a11y.spec.ts :: larger text, high contrast and reduced motion are remembered once asked for`
- proof: `test tests/e2e/phase3.spec.ts :: each composed layout is announced to screen readers in one sentence`
- proof: `test tests/announce.test.ts :: says the objective, how many steps and which comes first, from the composed layout`

## C17 · WebMorph is a domain-free engine
**Limited.** A second, unrelated catalog (payment operations) is composed by the same code, in tests and in
`npm run engine:demo` (terminal). There is no in-app page for it (decision U2), and it is not a published package.
- proof: `test tests/engine-domain.test.ts :: follows the brief's example: failed transactions → root cause → related events → resolution`
- proof: `test tests/engine-domain.test.ts :: imports nothing outside src/morph/engine`
- proof: `test tests/engine-domain.test.ts :: is what CampusMorph runs: the student compose() is the engine with the student catalog`
- proof: `file scripts/engine-demo.ts`
- proof: `file src/morph/engine/README.md`
- proof: `readme npm run engine:demo`

## C18 · Model latency
**Limited.** Measured on the held-out run with gpt-oss-20b, model alone. Page speed is C21.
- proof: `json fixtures/evaluation/results/latest.json modes.model.latencyMs.p50 = 620`
- proof: `json fixtures/evaluation/results/latest.json modes.model.latencyMs.p95 = 909`
- proof: `readme p50 620 ms · p95 909 ms`

## C19 · Learning measurably helps (simulation)
**Limited.** Simulated students, not measured people. 276 students with a known habit, 30 views each, through the
real composition and learning code. With the shipped weights (preference 0.20, E-110) the used step moves up for
39.5 % of them, against none without learning and 17.8 % with the earlier 0.10 weight. After a change of mind,
fading adapts for 30.1 % against 17.0 % without fading. A learned habit moves a step about one place. The evaluation
page draws these curves from the results file, labelled as simulated students.
- proof: `json fixtures/evaluation/results/adaptation.json scenarios.steady habit.learning, fading (shipped).studentsImproved = 39.49`
- proof: `json fixtures/evaluation/results/adaptation.json scenarios.changes mind at session 16.learning, fading (shipped).studentsImproved = 30.07`
- proof: `json fixtures/evaluation/results/adaptation.json scenarios.changes mind at session 16.learning, no fading.studentsImproved = 17.03`
- proof: `ci npm run adapt:check`
- proof: `readme moves up for 39.5 % of them`
- proof: `test tests/learning-chart.test.ts :: draws both scenarios from the results file, shipped setting last`
- proof: `test tests/e2e/phase5.spec.ts :: the evaluation page shows the AI layer's live counts, and nothing about who asked what`

## C20 · The layout explains what would change it
**Proven.** Each line is the same request composed again with one cause removed.
- proof: `test tests/counterfactual.test.ts :: names an urgent step and says where it would be without that urgency`
- proof: `test tests/counterfactual.test.ts :: every move it reports is what composing without that cause actually gives`
- proof: `readme What would change this layout`

## C21 · Page speed is measured, on a desktop and a slowed phone
**Limited.** `npm run speed:measure`: production build on the local machine, AI off, 8 runs per page after a warm-up.
The phone profile slows the CPU four times and adds 150 ms latency at 9 Mbps. Not measured on the hosted site or on real
devices; no Lighthouse score. Responsiveness is the slowest interaction (Event Timing) while typing in the search box and
opening "Why this layout?": at most 192 ms on the desktop and 168 ms on the phone across two runs, both under the 200 ms that counts as good. Layout shift is at most 0.001 on the desktop and 0.014 on the phone after P-099 and P-103 (re-measured after W-099, V-116; composing on Home made phone steps about 0.4 s slower).
- proof: `json fixtures/evaluation/results/speed.json desktop.1.stepsReadyMs.p50 = 677`
- proof: `json fixtures/evaluation/results/speed.json phone.1.stepsReadyMs.p50 = 1789`
- proof: `json fixtures/evaluation/results/speed.json phone.1.lcpMs.p50 = 1124`
- proof: `json fixtures/evaluation/results/speed.json phone.3.clsMax = 0.014`
- proof: `json fixtures/evaluation/results/speed.json desktop.1.clsMax = 0.001`
- proof: `json fixtures/evaluation/results/speed.json responsiveness.phone.whyThisLayoutMs = 144`
- proof: `file tests/speed/speed.spec.ts`
- proof: `readme steps are ready in 677 ms (p50) on a desktop and 1.8 s on a slowed phone`

## C22 · Messy and adversarial requests
**Limited.** 44 requests (shorthand, typos, prompt injection, requests to change records, off-domain, noisy text).
After the W-086 rules, 93.2 % on rules alone. Not held-out: their failures were seen while the rules were written.
- proof: `json fixtures/evaluation/results/messy-latest.json modes.rules.intentAccuracy = 93.2`
- proof: `test tests/typo-tolerance.test.ts :: correctWords`
- proof: `readme 70.5 % before the W-086 typo, shorthand and refusal rules, 93.2 % after`

## C23 · Home leads with what needs attention, before the student asks
**Proven.** Stated thresholds only: an exam within 3 days, attendance below 75 % in a subject with a class tomorrow,
an overdue fee. The card names the reason, lists the steps its plan will show and can be dismissed for three days.
In-app only; nothing is sent by email or notification.
- proof: `test tests/predict.test.ts :: leads only with records past a threshold, most pressing first, each opening a request the rules resolve`
- proof: `test tests/predict.test.ts :: stays quiet below the thresholds: an exam 4 days away, low attendance with no class tomorrow, fees not yet overdue`
- proof: `test tests/e2e/phase3.spec.ts :: Home leads with what needs attention, opens its plan, and Not now hides it`
- proof: `readme Proactive Home`

## C24 · Saved views follow the account
**Proven.** A named view is stored with the student's membership (request text and encoded slots only, never records),
re-validated when opened, and visible only to its owner. It opens on any device, at the step the student last reached
(kept in Redis per view; the first step without it), from Home or from the search box on any page.
- proof: `test tests/saved-views.test.ts :: every read and write is scoped to the signed-in student's own membership`
- proof: `test tests/saved-views.test.ts :: another student's view is not found, not changed: rename and delete match nothing`
- proof: `test tests/saved-views.test.ts :: opens a saved view with re-validated slots, and says so when it no longer matches the catalog`
- proof: `test tests/e2e/phase3.spec.ts :: a saved view is kept with the account: open, rename, delete, and other students never see it`
- proof: `file prisma/migrations/20261207010000_saved_views/migration.sql`
- proof: `test tests/saved-at-step.test.ts :: remembers the step reached per view and per student`
- proof: `test tests/saved-at-step.test.ts :: opens at the first step when nothing is remembered or Redis is down`
- proof: `test tests/e2e/phase5.spec.ts :: a saved view opens at the step reached, from Home and from the search box on any page`

## C25 · Steps finish the job
**Proven.** A signed-in student downloads their own exams and deadlines as an `.ics` file (session only, no shareable
link), sets "what if I skip" with a slider in the recovery step, and prints a fee statement marked as example records.
- proof: `test tests/ics.test.ts :: has one all-day event per exam, deadline and fee due date, with escaped text`
- proof: `test tests/ics.test.ts :: is valid line-wise: CRLF endings and no line over 75 octets`
- proof: `test tests/e2e/phase3.spec.ts :: steps finish the job: calendar export, a skip slider and a printable fee statement`

## C26 · The AI layer is metered and visible
**Proven.** The evaluation page shows the last 24 hours on its own server: requests interpreted, rules versus model,
plan-cache hits, average model time, how often the rules stood in, the breaker's state, and the average server time per
composed view split into reading records, interpreting and composing. Counts and times only.
Not claimed: the hosted site's figures, which depend on its traffic.
- proof: `test tests/ops.test.ts :: sums the last 24 hours by outcome, with cache hit rate and average model time`
- proof: `test tests/ops.test.ts :: stores counts only, keyed by hour, and nothing for the evaluation runner`
- proof: `test tests/ops.test.ts :: averages server time per composed view by phase`
- proof: `test tests/e2e/phase5.spec.ts :: the evaluation page shows the AI layer's live counts, and nothing about who asked what`

## C27 · Each demo visitor gets a private copy, and the demo survives losing the AI or Redis
**Proven** locally. With `DEMO_PRIVATE_COPIES=true`, a one-click student opens the visitor's own copy, so two visitors
never see each other's changes; past a cap the shared account signs in instead. The scripted demo is rehearsed end to
end with the AI off and with Redis unreachable. Not claimed: a rehearsal against the hosted site.
- proof: `test tests/e2e/phase5.spec.ts :: two judges who click the same example student each get a private copy`
- proof: `test tests/demo-copies.test.ts :: at a cap, the shared account signs in instead and says so, so the click never fails`
- proof: `test tests/rehearsal/demo.spec.ts :: the scripted demo runs from start to finish`
- proof: `readme each click opens the visitor's own private copy of that student`
