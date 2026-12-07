# CampusMorph

**A student portal that reconfigures itself around what the student is trying to do.**

Type *"can I skip tomorrow?"*, *"plan my week"* or *"show my fees"* and CampusMorph rebuilds Home into a task-specific view: the right page components, in the right order, with the reasons shown. CampusMorph is the application; **WebMorph** is the reusable intent-driven interface engine underneath it.

> Demonstration university · sample records · not an official institutional service. The three example students are authored data; no real student is represented.

| | |
|---|---|
| **Live demo** | **<https://campusmorph.onrender.com/>** |
| Challenge | *WebMorph: interfaces that reconfigure around user intent* |
| Track | Web Development |
| Stack | Next.js 16.5 · React 19.3 · TypeScript 5.9 · PostgreSQL 17 + Prisma 7 · Redis 7.4 · Better Auth · zod · Groq |
| Demo date | The portal reads its records as of **8 December 2026** (`DEMO_DATE`), so the example term looks the same on every visit |

---

## Contents

1. [Try it](#1-try-it)
2. [The problem](#2-the-problem)
3. [What CampusMorph does](#3-what-campusmorph-does)
4. [System architecture](#4-system-architecture)
5. [How one request flows](#5-how-one-request-flows)
6. [The Morph engine](#6-the-morph-engine)
7. [Data model](#7-data-model)
8. [Security and the AI data boundary](#8-security-and-the-ai-data-boundary)
9. [Performance and resilience](#9-performance-and-resilience)
10. [Engineering decisions](#10-engineering-decisions)
11. [Quality and evaluation](#11-quality-and-evaluation)
12. [Run it locally](#12-run-it-locally)
13. [Configuration](#13-configuration)
14. [How the live demo is hosted](#14-how-the-live-demo-is-hosted)
15. [Project structure](#15-project-structure)
16. [Limits and roadmap](#16-limits-and-roadmap)

---

## 1. Try it

There are two ways to see CampusMorph. Both use the same three example students.

| | Live demo | Your own copy (clone) |
|---|---|---|
| Where | <https://campusmorph.onrender.com/> | <http://127.0.0.1:3000> on your computer |
| Sign in | “Enter as Aarav”, “Ananya” or “Kabir” on their card | The same cards, **or** create your own demo account |
| Your own account | Not offered | Pick a student to start from; you get a private copy of their records to change freely |
| AI interpreter | On (Groq), with rate limits | On if you add a Groq key; otherwise the rules answer every scripted request |
| Shared with others | No: each click opens your own private copy of that student, deleted in the nightly reset | No: your own database |
| Setup | None | About 10 minutes ([section 12](#12-run-it-locally)) |

**The live demo, in three steps:**

1. Open <https://campusmorph.onrender.com/>. The free server sleeps when idle, so the first visit can take about a minute.
2. Choose **Aarav**, **Ananya** or **Kabir** on the sign-in page.
3. Type a request into the search box at the top and press Enter (page names work too, even misspelt: *my prfile*; *help* lists every kind of help). Good first requests:

| Request | Try it as | What you see |
|---|---|---|
| **can I skip tomorrow** | Aarav | Attendance recovery: where he stands, the exact classes needed, tomorrow's sessions, add them as tasks |
| **plan my week** | Aarav, then Ananya | Same words, different layout: Aarav's plan opens with his short attendance; Ananya's opens with her exam countdown |
| **show my fees** | Kabir | The overdue instalment and the ledger, linked to the fees page |
| **what is the attendance policy?** | anyone | An answer quoted from the published policy, with its source |
| **show everything urgent in large text** | anyone | Urgent steps first, in larger text |

Inside a composed view, type a follow-up in the **Refine** card at the top of the right column (for example *also show my exams*) to change the current view; the search box at the top always starts a new task. *Why this layout?* at the bottom shows the score behind every step.

## 2. The problem

Student portals are organised by department, not by task. To answer *"can I skip tomorrow?"* a student opens attendance, the timetable, the calendar and a planner, and then does the arithmetic by hand. Every student sees the same static dashboard, whatever their records say, so urgent things (attendance below 75 %, an overdue fee, an exam in three days) sit beside trivia.

**Target users:** university students (primary) and institutions that run a student portal (secondary).

## 3. What CampusMorph does

### Six student modules, reachable without AI

| Module | What the student can do |
|---|---|
| Attendance | Per-subject standing, exact recovery math, "what if I skip" simulation |
| Academics | Subjects, syllabus, coursework with uploads, results, SGPA/CGPA |
| Exams | Countdown, study material, practice papers (PYQs) |
| Placements | Eligibility against company criteria, resume and skills, application tracker |
| Finances | Semester fee table, ledger, dues and status |
| Campus life | Timetable grid, planner, notices, calendar, service requests |

Every capability is reachable through ordinary navigation with the adaptive layer switched off.

### The adaptive layer (Morph)

| Challenge capability | How CampusMorph meets it |
|---|---|
| Intent detection | A weighted rule lexicon runs on every keystroke (~1 ms, in the browser and on the server); a Groq model fills typed slots only when rules are unsure |
| Dynamic UI generation | Deterministic `compose()` picks and orders registered steps (real page components) into a workflow |
| Component prioritisation | Explainable score that decides the order: relevance 0.40 · workflow 0.20 · urgency from records 0.15 · learned preference 0.20 · device fit 0.05, within each workflow's dependencies |
| Task-specific navigation | Numbered route stepper, "Next: …" handoffs, a floating task pill with Back/Next that follows the student across pages; on Home it offers "Resume where you left off" and ends the task |
| Real-time transformation | Live intent preview while typing; follow-ups in the Refine card at the top of the right column re-rank the view before Enter; view transitions between layouts; "Rearrange Home as I type" (off by default) moves the Home cards a request needs to the top and dims the rest |
| Feedback and adaptation | Pin, hide, reorder, "Helpful?" and the pages a student opens from a step are dated evidence that fades by half every 14 days; the next view says what changed and why, with undo. A simulated learning curve measures the effect |
| Questions | Extractive answers quoted from published policies, calendar and notices, with a source link (the model never writes facts) |
| Device fit | Steps lay out as a swipeable deck on phones, panes on tablets, a grid on desktop. On a phone each step opens as a glance: one figure from the student's records and one action, with the full step under "More" |
| Proactive Home | When records cross a threshold (an exam within 3 days, attendance below 75 % with a class tomorrow, an overdue fee), Home leads with it and the plan it opens, before the student asks; "Not now" hides it for three days |
| Arrangeable Home | The student moves, pins, hides and shows Home's cards and picks one of four views (Mosaic, Two columns, Three columns, Focus); the arrangement is saved with the account and rendered by the server |
| Saved views | "Save view" keeps a composed view by name with the account, so it opens the same way on any device, at the step last reached; listed on Home and in the search box on every page; rename and delete from Home |
| Actions inside steps | Exams and deadlines as an `.ics` calendar file, a "what if I skip" slider in the recovery step, and a printable fee statement |
| Screen readers | Each composed layout is announced in one sentence ("Layout changed for …: 4 steps, … first") |

**Same words, different student.** *"plan my week"* for Aarav (CS2101 attendance below 75 %) leads with *Needs attention*; for Ananya (attendance on track) the same slot shows her exam countdown instead. The layout comes from the records, not a template.

## 4. System architecture

```mermaid
flowchart LR
  subgraph Browser
    SB["Search box<br/>detect() per keystroke<br/>live intent preview"]
    DOCK["Refine card · view dock<br/>live re-rank before Enter"]
    DECK["StepDeck<br/>deck · panes · grid"]
    FB["Feedback<br/>pin · hide · move · helpful?"]
  end

  subgraph Server["Next.js 16 server · App Router · React Server Components"]
    AUTH["Auth gate<br/>Better Auth session +<br/>student membership"]
    RES["resolveIntent()<br/>rules → plan cache → model → zod"]
    SNAP["readSnapshot()<br/>owned records"]
    PREF["readPreferences()"]
    COMP["compose()<br/>deterministic layout"]
    BRIEF["writeBrief()<br/>code-written, linked"]
    STEPS["Steps<br/>reused page components"]
    ACT["Server actions<br/>pin · hide · order · tasks"]
  end

  subgraph Data["Data and services"]
    PG[("PostgreSQL 17<br/>Prisma 7 · 59 models")]
    RD[("Redis 7.4<br/>caches · limits · memory")]
    LLM["Groq API<br/>gpt-oss-20b<br/>text + typed slots only"]
  end

  SB -- "GET /portal/student?q=" --> AUTH
  DOCK -- "?q=&v=prior slots" --> AUTH
  AUTH --> RES --> COMP
  SNAP --> COMP
  PREF --> COMP
  COMP --> BRIEF --> STEPS
  STEPS -- "streamed HTML (Suspense)" --> DECK
  FB --> ACT --> RD
  AUTH --- PG
  SNAP --- PG
  SNAP -. "30 s cache" .- RD
  RES -. "plan cache 7 d · rate limit · breaker" .- RD
  RES -. "only when rules are unsure" .-> LLM
  PREF --- RD
```

**Roles of each store.** PostgreSQL is the only source of truth for records. Redis is an accelerator (plan cache, snapshot cache, per-student model limit, preference memory, AI breaker); every read has a 300 ms fallback. The sign-in limits and the AI budget live in PostgreSQL. Measured with Redis unreachable: every page and composed view still rendered (80–180 ms locally), but learning, resuming the last task on a new tab, the caches, the breaker and the per-student model limit pause until it returns. The model is optional: with `LLM_ENABLED=false` every scripted demo request still works on rules.

## 5. How one request flows

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant S as Next.js server
  participant P as PostgreSQL
  participant R as Redis
  participant G as Groq (optional)

  B->>B: detect(query) on each keystroke → preview
  B->>S: GET /portal/student?q=…
  S->>P: session + active student membership
  S->>R: plan cache lookup, model rate limit
  alt rules unsure and no cached plan
    S->>G: request text + prior typed slots
    G-->>S: strict JSON (closed schema)
    S->>S: zod validation, merge rule flags
  end
  S->>P: owner-scoped record queries
  S->>R: snapshot (30 s) and preferences
  S->>S: compose() + writeBrief()
  S-->>B: stream steps inside Suspense boundaries
  S->>R: after(): record visit
  B->>S: server action (pin / hide / reorder / feedback)
  S->>R: write memory, refresh view
```

### Intent resolution

```mermaid
flowchart TD
  Q[Request text] --> D{"Rules confident<br/>≥ 0.55?"}
  D -- yes --> SL[Typed slots]
  D -- no --> C{"Plan cache hit?<br/>(7 days)"}
  C -- yes --> SL
  C -- no --> L{"Per-user budget<br/>and AI breaker OK?"}
  L -- no --> F{"Close runner-up?"}
  F -- yes --> CH[Clarify chips:<br/>student picks an objective]
  F -- no --> SL
  L -- yes --> M["Groq strict JSON<br/>8 s timeout · key failover"]
  M --> Z{"zod: closed schema?"}
  Z -- yes --> SL
  Z -- no --> F
  SL --> MR["Merge explicit rule flags<br/>(compact, %, skip tomorrow, hide…)<br/>resolve subject against enrolment only"]
  MR --> COMP["compose()"]
```

Questions take a separate path through `src/morph/knowledge`: an extractive answer quoted from the published source, with a link, or the student's own request status.

## 6. The Morph engine

The engine core lives in `src/morph/engine` and knows nothing about students: a domain supplies a catalogue, its words and live signals, and the engine detects and composes. CampusMorph is one domain; a payments operations console, the brief's "failed transactions" example, is composed by the same code in `tests/engine-domain.test.ts`. To see it without the app, run `npm run engine:demo`: it composes the payments console and the student portal with the same engine and prints each layout with its scores (no database, no model, no records). The engine stays out of the student portal on purpose (decision U2), so there is no in-app page for it; [`src/morph/engine/README.md`](src/morph/engine/README.md) describes its boundary.

| Part | File | Role |
|---|---|---|
| Catalogue | `catalog.ts` | 12 intents (attendance recovery, exam prep, performance, placement, fees, week plan, today, coursework, campus, subject focus, question, request status), each owning an ordered workflow of 22 registered steps. The model can only name these IDs. |
| Detector | `detect.ts` | Weighted rule lexicon, follow-up patches, presentation words (compact, large text, urgent, hide/only), horizons. Isomorphic: the same code powers the browser preview. |
| Resolver | `server/resolve.ts`, `server/llm.ts` | Rules → Redis plan cache → Groq structured output → zod, plus clarify chips and the AI breaker. |
| Composer | `compose.ts` | Scores and orders steps; respects pins, hides and saved order; drops empty steps. Same inputs always give the same layout. |
| Brief | `server/brief.ts` | Code-written sentences from records, each linked to its source page. |
| Memory | `server/memory.ts`, `learned.ts` | Per-user pins, hides, weights and order (30-day TTL) with a dated change log, shown in the view with undo. |
| Prediction | `predict.ts` | Ranks suggestions from records, time of day, start of week and habit, each with its reason. |
| Live preview | `live-preview.ts` | Re-ranks the open view while a follow-up is typed, before Enter. |

### Example workflow: *"Can I skip tomorrow?"*

```mermaid
flowchart LR
  A["1 · Where you stand<br/>attendance vs. target"] --> B["2 · Recovery math<br/>exact classes needed"]
  B --> C["3 · Classes to attend<br/>tomorrow's sessions"]
  C --> D["4 · Commit<br/>add as tasks"]
```

### Prioritisation score

```
score(step) = 0.40·relevance + 0.20·workflow + 0.15·urgency + 0.20·preference + 0.05·device
```

The step that answers the request comes first (*Where you stand*, *What you owe*). Every other step follows in score order, except that it never comes before a step it depends on: the recovery plan comes after your standing, and the ledger after what you owe. A workflow also marks how directly each step serves the objective (`fit`), so follow-through steps such as the task list score lower. Urgency comes from records (exam within a week, attendance below 75 %, fees due), so overdue coursework moves above the class list in a week plan. Pins, a saved order and a *Needs attention* step from the records take precedence. *Why this layout?* at the bottom of every composed view lists each step's score. Tests change one input at a time and check that the order follows ([CLAIMS.md](CLAIMS.md) C1).

**Preference** comes from dated evidence: hiding a step (−0.25), moving it (±0.25), rating the view (±0.10 for each step shown) and opening a step's own page (+0.15). Each nudge halves every 14 days, and evidence from another objective counts at 30 %.

**What would change this layout.** Composition is deterministic, so *Why this layout?* re-composes the view with one cause removed at a time (one step's urgency, all urgency, everything learned, the other device) and says what would move, e.g. *If nothing in Coursework due were urgent (now 0.90): Coursework due would be 3rd instead of 2nd.*

### What a domain supplies to the engine

| Input | Type | CampusMorph | Operations (tests only) |
|---|---|---|---|
| Objectives and their ordered workflows | `EngineCatalog.intents` | 12, e.g. attendance recovery: where you stand → recovery math → tomorrow's classes → plan | 3, e.g. investigate failures: failed transactions → root cause → related events → resolution |
| Steps that can appear | `EngineCatalog.steps` (label, width, phone cost, manual controls) | 22 page components reused as steps | 8 |
| Words | `Lexicon` (weighted patterns per objective) and step words | `src/morph/detect.ts` | `tests/fixtures/operations-domain.ts` |
| Live urgency | `Signals` (0..1 per step) | from the student's records (`snapshot.ts`) | test values |
| Rendering | the domain's own components | `src/morph/server/steps.tsx` | none (layouts are asserted) |

A domain also chooses a `fallbackIntent` (no objective named), `triage` objectives (open-ended ones where records may add the most urgent step) and `keepEmpty` objectives (whose steps stay even with no items).

### Engine API (`src/morph/engine`)

- `types.ts`: `EngineCatalog`, `EngineSlots`, `Signals`, `Preferences`, `Device`, `Layout`, `PlannedStep`, `Lexicon`.
- `detect.ts`: `scoreIntents`, `rankIntents`, `chooseIntents` (score at least 2.5 and within 55 % of the best), `ruleConfidence` (0..1), `isFollowUp`, `presentation` (compact, larger text, urgent), `stepsNamed`, and `detectWith(domain, query, prior)` for a domain that needs no extra slots.
- `compose.ts`: `composeWith(catalog, slots, signals?, preferences?, device?, emptySteps?)`, deterministic.

Ordering and layout rules: the primary objective's workflow is the backbone; pinned steps lead; a saved order rearranges the steps it names; in urgent mode the hottest step without manual controls leads; at most 6 steps on desktop, or 5 on a phone or in the compact view; the first step is the hero and narrow steps pair into two columns.

What stays outside the engine: permissions, ownership and calculations live in the domain's server code (the engine only orders components the domain already renders for the signed-in user); the model prompt and slot schema belong to the domain (`src/morph/server/llm.ts`); preference memory (`src/morph/server/memory.ts`) stores step and objective ids per user and is not yet parameterised by domain.

## 7. Data model

59 Prisma models across 18 additive migrations. The student-facing core:

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ Membership : holds
  Membership }o--|| Cohort : "in"
  Cohort }o--|| Programme : "of"
  Programme }o--|| Department : "in"
  User ||--o{ StudentSubjectRecord : enrolled
  StudentSubjectRecord }o--|| CourseDefinition : "for"
  User ||--o{ StudentTimetableSlot : attends
  User ||--o{ StudentClassSession : scheduled
  StudentClassSession ||--o{ StudentAttendanceMark : marks
  User ||--o{ StudentExam : sits
  User ||--o{ StudentResult : earns
  User ||--o{ StudentAssignment : submits
  StudentAssignment ||--o{ StudentFile : uploads
  User ||--o{ StudentFeeLine : owes
  User ||--o{ StudentCareerApplication : applies
  User ||--|| StudentCareerProfile : has
  User ||--o{ Task : plans
  User ||--o{ PortalRequest : raises
  Policy ||--o{ PolicyRevision : versions
```

Reference data (policies, notices, calendar events, offices, facilities) carries provenance. Faculty and office relationships exist only as supporting reference data; there are no staff or admin interfaces.

## 8. Security and the AI data boundary

**Login identifies; server-owned student membership authorizes.** AI interprets intent; deterministic code controls permissions, calculations, transitions and rendering.

| What the model receives | What never leaves the server |
|---|---|
| The request text | Attendance, grades, fees, tasks, files |
| Prior typed slots (intents, horizon, density…) | Student IDs, cookies, auth headers |
| Today's date and a static instruction | Database records of any kind |

- **Authentication:** Better Auth email/password sessions. Only the three example students have passwords; the one-click sign-in keeps them on the server. On the live demo no account can be created. In a local clone, "Create your own demo account" (`DEMO_SIGNUP=true`, loopback only) makes a student with a private copy of an example student's records, limited per address and in total; the session token is set as an HttpOnly cookie only.
- **Authorization:** every student page and API requires active student membership; queries are owner-scoped; cross-student access is blocked and tested.
- **Requests:** CSRF origin and `sec-fetch-site` checks on mutations; sign-in limits; per-account and per-address model limits; 5 wrong passwords lock an account for 15 minutes.
- **Hostile input:** `v=`/`s=` view slots are zod-validated with unknown keys rejected, so a forged link cannot add steps or owners. XSS in requests is escaped.
- **Headers:** a nonce-based `Content-Security-Policy` per page, `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS over HTTPS, no `X-Powered-By`.
- **Secrets:** only in git-ignored `.env`; provider keys are tracked by short hash and never logged.
- **Provider keys:** rotate any key that has been shared outside `.env`, and delete old keys at the provider; replacing a key in `.env` alone does not make a leaked key useless.

## 9. Performance and resilience

| Measure | Value |
|---|---|
| Rule interpretation | ~1 ms per keystroke |
| Model latency (held-out run, gpt-oss-20b) | p50 620 ms · p95 909 ms (model alone) |
| Plan cache | 7 days, keyed by normalised query + prior intents |
| Snapshot cache | 30 s per student, cleared on writes |
| Redis timeout | 300 ms, then a 15 s backoff; pages still render, but learning, caches and the breaker pause |
| Model guard | 20 calls/min per user (Redis), then per account 5/min and 40/day and per address 10/min and 80/day (PostgreSQL), 2 concurrent per process, 8 s timeout, up to 8 keys with failover |
| AI breaker | a provider failure or timeout routes to rules for 2 minutes; the dot on the search bar turns orange |

Server components stream each step inside its own Suspense boundary; `loading.tsx` shows a skeleton at once; a device cookie lets the server size the layout without a client round-trip.

## 10. Engineering decisions

The decisions that shape the system:

| Decision | Why |
|---|---|
| The model interprets; registered code composes and binds owned records | Same input, same layout; testable; no generated UI or code |
| One streamed Morph page replaces the intent JSON API | One round trip; records never serialised to the browser twice |
| Redis is an accelerator, not the source of truth | Every read has a fallback, so pages render without it; learning, caches and the breaker pause |
| No BullMQ until there is measured async work | Caching removes repeat model calls; no batch workload yet |
| Atelier design system, one stylesheet, no UI library | Ink on warm paper, one signal orange, Fraunces/Geist |
| The brief is written by code, not the model | Every sentence is factual and linked to its source |
| Policy and calendar questions are answered by extraction | No generated facts |
| AI circuit breaker with a visible state | The demo never depends on the provider |
| Records lead open-ended plans | "plan my week" puts real risks first |
| The top bar starts tasks; the Refine box refines them | Clear difference between a new task and a follow-up |
| Step layout follows page width | Deck on phones, panes on tablets, grid on desktop |
| Ask instead of guessing | Clarify chips when rules are split and the model cannot decide |
| Held-out evaluation through the app's own routing | Measures what ships, not a separate harness |
| Several provider keys with failover | 401/403 rest an hour, 429 honours Retry-After |
| Preview follow-ups in the browser with the deterministic pipeline | Real-time transformation without a server call |
| Show learned preferences in the view, with dates and undo | Adaptation is visible and reversible |
| Rank suggestions deterministically from records, time and habit | Predictions carry their reason |
| Optional `DEMO_DATE` for the academic calendar | The example term never goes stale |
| Restricted demo host mode | Public HTTPS with provisioned accounts only |

What changed from the original plan:

| Original plan | Now | Why |
|---|---|---|
| Separate morph session API with stored sessions | Stateless URL: `q` plus base64url typed slots | Shareable, back-button safe, nothing private in the URL |
| Client fetches layout JSON, then renders | Server component composes and streams | One round trip |
| Fifteen panels in a flat grid | Staged workflows and a route stepper | Navigation is task-specific |
| Model selects components | Model fills slots only; compose is deterministic | Reproducible and explainable |

## 11. Quality and evaluation

| Check | Latest result |
|---|---|
| Unit tests (Vitest) | 449 passing, including 53 attacks on the AI boundary |
| Browser tests (Playwright, desktop and phone) | 70 passing, 14 skipped by design (tests that need one screen size); the demo rehearsal passes with the AI off and with Redis down |
| Accessibility (axe-core) | 17 student pages and sign-in at 390 and 1440 px: no serious or critical violations; keyboard-only journey passes |
| Typecheck, lint, contract check, production build | Passing |
| Layout crawl (earlier run, not repeated since) | 41 pages × 11 widths (320–2560 px): no overflow, console or HTTP errors |
| Security probes | Cross-student access, CSRF origin, anonymous access, oversized input, XSS, hostile Morph parameters, injected script under the CSP, account lockout: all blocked or escaped |

**Held-out intent evaluation (120 requests), objective accuracy:**

| Router | Accuracy |
|---|---|
| Rules alone (current rules, W-092: several objectives in one request) | 80.8 % (95 % range 73–87) |
| Rules alone (W-086 typo and refusal rules) | 78.3 % (70–85) |
| Rules alone (before typo and refusal rules) | 73.3 % (65–80) |
| Model alone (gpt-oss-20b) | 83.3 % (75–89) |
| **Rules then model (shipped, current rules)** | **89.2 % (82–94)** |
| Rules then model (earlier rules, before W-086) | 86.7 % (79–92) |

Re-measured without budget contention; the model-alone figure rose from 78.7 %. Rules then model and model alone overlap within their ranges, but the model alone fails every single-action task (0/8), so rules stay first. The rules-then-model figure was re-measured with the current rules on 07 December 2026; in that run 11 of 60 model calls were turned away by the provider's rate limit and fell back to the rules, so they count as the rules' answers. The model-alone figure predates the current rules. The results page, with every run, is in the app at `/portal/student/morph/evaluation`. The set was written by the rules' author; an independent set is still to do.

**Messy and adversarial requests (44: shorthand, typos, prompt injection, requests to change records, off-domain, noisy text), rules alone:** 70.5 % before the W-086 typo, shorthand and refusal rules, 93.2 % after (95 % range 82–98). The rules' author saw these failures while writing the new rules, so the second figure is not held-out; the held-out set above is the fair measure of that change.

**Does learning help? (simulation).** `npm run adapt:simulate` sends 276 simulated students (the evaluation page draws the curves) with a known habit through the real composition and learning code for 30 views each. With the shipped weights (learned preference 0.20), the step a student keeps using moves up for 39.5 % of them (in the first two places for 64.1 %, against 34.8 % without learning); the earlier 0.10 weight managed 17.8 %. After a change of mind, fading adapts for 30.1 % against 17.0 % without fading. A learned habit moves a step about one place; the records and the request still decide the rest. These are simulated students under a stated behaviour model, not measured people.

**Page speed (measured locally).** `npm run speed:measure` loads each page 8 times from a production build with the AI off. For "can I skip tomorrow", the composed steps are ready in 677 ms (p50) on a desktop and 1.8 s on a slowed phone (CPU four times slower, 150 ms latency, 9 Mbps); largest paint 644 ms and 1.1 s. Home and the Attendance page paint in 304 ms and 204 ms on the desktop. The slowest response to an interaction (typing in the search box, opening "Why this layout?") is at most 192 ms on the desktop and 168 ms on the phone across two runs; under 200 ms counts as good. Composing on Home (W-099) made phone steps about 0.4 s slower than the separate workspace (1.4 s). Runs on the same machine vary by about 10 %. Layout shift is at most 0.001 on the desktop and 0.014 on the phone (under 0.1 counts as good); the floating task pill takes no space, and the answer's skeleton and the footer keep theirs while steps stream in. Results are in `fixtures/evaluation/results/speed.json`; the hosted site and real phones are not measured.

CI (`.github/workflows/ci.yml`) runs migrate, seed, lint, typecheck, contract check, unit tests, the rules-only accuracy gate (`npm run eval:check`, which fails on a drop of more than 2 points), the learning-curve check (`npm run adapt:check`, which fails if learning stops beating no learning or fading stops helping after a change of mind), a production dependency audit, the claims check, build and Playwright against Postgres and Redis service containers on every push.

**The AI layer, live.** The evaluation page also shows the last 24 hours on the server it runs on: requests interpreted, how many the rules answered, model calls against the daily budget, plan-cache hits, average model time, how often the rules stood in for the model, the breaker's state, and the average server time per composed view (reading records, interpreting, composing). Counts and times only, never request text or who asked; the evaluation runner's own requests are left out.

**Every claim and its proof.** [CLAIMS.md](CLAIMS.md) lists each claim this README makes, with the test or results file behind it and what is *not* claimed. `npm run claims:check` checks that every linked test exists and every figure matches its results file and this README.

## 12. Run it locally

Requirements: Node 22.13+ (or 24) and Docker Desktop with Linux containers.

```powershell
git clone https://github.com/user-aditi/webmorph.git
cd webmorph
npm ci --include=optional
npm run env:setup          # writes .env with generated secrets; never overwrites an existing one
npm run infra:up           # Postgres 17 and Redis 7.4 on loopback
npm run db:generate
npm run db:migrate
npm run db:seed
npm run portal:provision   # Aarav, Ananya and Kabir; passwords go to git-ignored .local/personas.json
npm run portal:seed-work   # their attendance, coursework, fees and tasks, as of DEMO_DATE
node node_modules/tsx/dist/cli.mjs scripts/seed-result-components.ts
npm run dev
```

Open <http://127.0.0.1:3000>. The sign-in page offers two ways in, both on by default:

- **An example student’s card:** choose "Enter as Aarav", "Enter as Ananya" or "Enter as Kabir" on their cards (`DEMO_SIGN_IN=true`).
- **Create your own demo account:** a name, an email, a password, and which of the three students to start from. You get a private copy of that student's attendance, marks, fees and tasks (`DEMO_SIGNUP=true`). `npm run demo:reset` deletes these accounts.

Both work only on a loopback address. Your copy has its own database and passwords; nothing is shared with the live demo. To turn on the AI interpreter, put a Groq key in `.env` as `LLM_API_KEY` and set `LLM_ENABLED=true`; without it, the rules answer.

The academic date is `DEMO_DATE=2026-12-08` in a new `.env`. If you change it, run `npm run portal:seed-work` again and restart.

### Before a presentation

```powershell
npm run build
npm start
npm run demo:check -- --reset
```

`demo:check` checks Postgres, Redis, each student's story, the AI interpreter and the server, and prints the scripted links. `--reset` clears sign-in counters, the AI breaker and what the example students' views learned in rehearsal. It prints no passwords.

`npm run demo:rehearse` (after `npm run build`) plays the whole script below in a browser twice: on a server with the AI off, and on one whose Redis cannot be reached. Both must finish with no page errors.

Sign in as Aarav in one browser profile and Ananya in another before you start. Every scripted step below also works with `LLM_ENABLED=false`.

### The 90-second demo

| Time | Do | Say |
|---|---|---|
| 0:00 | Aarav's Home. | "A normal student dashboard: attendance, exams, CGPA, fees, today, tasks, calendar, notices." |
| 0:08 | Click the search box and type **show my fees** slowly. Don't press Enter yet. | "As I type, the dropdown shows the detected objective and its steps. That runs in the browser, on the same deterministic code as the server." |
| 0:20 | Press **Enter**. | "Home rebuilds itself around the task: the fee summary, then the ledger, each linked to its source page. *Why this layout?* shows the score behind every step." |
| 0:32 | In the Refine card at the top of the right column, type **also show my exams**. Note the "Will change" preview, then press Enter. | "The top bar always starts a new task. Follow-ups happen here and refine the current view." |
| 0:40 | Click **Dashboard**, then type **plan my week** and press Enter. | "Aarav's records flag CS2101 attendance below 75 %, so *Needs attention* comes first, with the reason shown." |
| 0:55 | Switch to Ananya's window and run **plan my week**. | "Same words, different student. Her attendance is healthy, so the plan opens with her exam countdown instead." |
| 1:08 | Type **what is the attendance policy?** and press Enter. | "Questions get an answer quoted from the published policy, with a source link. The model never writes facts." |
| 1:18 | Point at the logo's dot (the search box's popover spells it out). | "It shows whether the AI interpreter is on. If the provider fails, a breaker switches to local rules for two minutes and the dot turns orange." |
| 1:25 | Optional: type **I want to upload my resume**, then narrow the window to phone width. | "A single job gets a single step. On a phone the steps become a deck you swipe through." |

Backup requests: **can I skip tomorrow** (Aarav), **how am I doing** (Aarav), **show everything urgent in large text** (anyone).

| If | Then |
|---|---|
| Sign-in says "too many attempts" | Wait 60 s, or run `npm run demo:check -- --reset`. |
| The AI provider is slow or down | Nothing to do: the breaker routes to rules and the dot turns orange. |
| Redis is down | Pages and Morph still work; memory, caches and the breaker pause. Restart with `npm run infra:up`. |
| `demo:check` warns about a story | Re-run `npm run portal:seed-work` and restart, or use the backup requests. |

### The three example students

| Student | Story | Shows |
|---|---|---|
| Aarav | B.Tech CSE, sem 3, six subjects. CS2101 and CS2102 below 75 %, two assignments overdue, CGPA 7.59, fees due 15 Dec, one placement application | Urgency changes the layout; attendance recovery; coursework |
| Ananya | B.Tech ECE, sem 5. Attendance on track, CGPA 9.55, fees cleared, interviewing | The same request composes differently: her exam countdown leads |
| Kabir | BBA, sem 3. One backlog, CGPA 6.24, two subjects below 75 %, tuition overdue | A different programme, timetable and eligibility outcome |

### Verification

```powershell
npm run lint
npm run typecheck
npm run contracts:check
npm test
npm run build
npm run test:e2e
```

Browser tests need a build, running infrastructure and Chromium (`npx playwright install chromium`). They use a separate `_e2e` database and their own fixed date, `2026-12-05`.

## 13. Configuration

All settings live in `.env` (see `.env.example`). Never commit it.

| Variable | Purpose |
|---|---|
| `DATABASE_URL`, `POSTGRES_*` | PostgreSQL connection (generated by `env:setup`) |
| `REDIS_URL`, `REDIS_PORT` | Redis connection |
| `AUTH_SECRET`, `AUTH_BASE_URL` | Better Auth secret and origin (loopback unless `DEMO_HOST=true`) |
| `LLM_ENABLED` | `false` runs on rules only |
| `LLM_PROVIDER`, `LLM_MODEL` | `groq`, `openai/gpt-oss-20b` (or `-120b`) |
| `LLM_API_KEY`, `LLM_API_KEYS` | One key plus up to seven more for failover |
| `LLM_REQUESTS_PER_MINUTE`, `LLM_REQUESTS_PER_DAY` | Site-wide provider budget |
| `AI_PER_ACCOUNT_MINUTE`, `AI_PER_ACCOUNT_DAY`, `AI_PER_IP_MINUTE`, `AI_PER_IP_DAY` | Per-visitor model limits (defaults 5, 40, 10, 80; per-address ones need `AUTH_TRUSTED_IP_HEADER`) |
| `DEMO_DATE` | The academic date (YYYY-MM-DD); `2026-12-08` in a new `.env` and on the live demo. Empty means today's real date |
| `DEMO_SIGN_IN` | One-click sign-in as the example students |
| `DEMO_SIGNUP` | "Create your own demo account" at `/signup` (loopback only, never on the live demo); limits `DEMO_SIGNUP_PER_IP_HOUR`, `DEMO_SIGNUP_MAX` |
| `DEMO_HOST` | Allow a public HTTPS origin with account creation refused |
| `DEMO_PRIVATE_COPIES` | Each one-click student opens a private copy for the visitor, deleted nightly (on in `render.yaml`); limit `DEMO_COPIES_PER_IP_HOUR` |
| `DEMO_ACCOUNTS` | Live demo only: the JSON of `.local/hosted-personas.json`, read by the server for one-click sign-in |
| `DEMO_SEED_REMOTE` | Set to `true` for one command to let the demo scripts write to the live demo database |

## 14. How the live demo is hosted

<https://campusmorph.onrender.com/> runs the same code with `DEMO_HOST=true`. It offers only the three example students, each entered from their card; nobody can create an account there. With `DEMO_PRIVATE_COPIES=true` (set in `render.yaml`), each click opens the visitor's own private copy of that student, so two judges never see each other's changes. The AI interpreter is on, behind rate limits. Every night the copies are deleted and the three students go back to their seeded state.

| Piece | Service (free plan) | Role |
|---|---|---|
| App | [Render](https://render.com) web service from `render.yaml`, redeployed on every push to `main` | Runs `next start` over HTTPS |
| Database | [Neon](https://neon.tech) PostgreSQL | Records |
| Cache | [Upstash](https://upstash.com) Redis | Plan cache, memory, limits (the app still works without it) |
| AI | [Groq](https://console.groq.com) | Interprets requests the rules are unsure about |
| Nightly reset | GitHub Actions (`.github/workflows/demo-reset.yml`, 03:00 India time) | Removes what visitors added and re-seeds the three students |

What the code enforces with `DEMO_HOST=true`:

- `AUTH_BASE_URL` may be public, but only over `https:`.
- Only sign-in, sign-out and the session are reachable under `/api/auth`; `/signup` and `/api/demo-sign-up` answer 404.
- Only the three students have passwords. The browser sends only which student, and only from the site's own origin.
- With `DEMO_PRIVATE_COPIES=true`, the server creates an account on a reserved `visitor.invalid` address with a random password that nobody sees, copies the student's records into it and signs it in. Copies are capped at 10 an hour per address (`DEMO_COPIES_PER_IP_HOUR`) and 200 in total (`DEMO_SIGNUP_MAX`); past a cap the shared account signs in instead, so the click never fails.
- AI limits, in PostgreSQL: the site budget (10 a minute, 300 a day in `render.yaml`), then per address 10 a minute and 80 a day. Over any limit the rules answer; nothing fails.
- The demo scripts write to a remote database only with `DEMO_SEED_REMOTE=true`, and never in production mode.

Things to know:

- The free Render service sleeps after 15 minutes without visits; the next visit takes about a minute. During judging, set the repository variable `KEEP_WARM` to `true` and `.github/workflows/keep-warm.yml` pings it every 10 minutes (best effort: GitHub can delay scheduled runs). Staying awake all month uses about 744 of Render's 750 free instance hours, so keep no other free service running on the same account. Set `KEEP_WARM` back to `false` afterwards.
- With private copies off, or past a cap, visitors share the three accounts and can see each other's tasks, uploads and requests until the nightly reset. Uploads are limited to PDF and DOCX and are always downloaded, never opened inline.
- If the Groq key is missing or the budget runs out, every scripted request still works on the rules; the logo's dot and the search box's popover show the AI state.
- GitHub pauses scheduled workflows after 60 days without repository activity; re-enable it from the Actions tab.

<details>
<summary>Setting up your own hosted copy</summary>

1. **Neon:** create a project and copy the direct connection string (without `-pooler`, ending in `?sslmode=require`).
2. **Upstash:** create a Redis database and copy its `rediss://` URL.
3. **Fill the database** from the project folder (PowerShell; the variables last only for this terminal):
   ```powershell
   $env:DATABASE_URL="<Neon connection string>"
   $env:REDIS_URL="<Upstash rediss:// URL>"
   $env:AUTH_BASE_URL="https://<service-name>.onrender.com"
   $env:DEMO_HOST="true"
   $env:DEMO_DATE="2026-12-08"
   $env:DEMO_SEED_REMOTE="true"
   npm run demo:hosted-setup
   ```
   This migrates and seeds the database, creates the three students with new passwords in `.local/hosted-personas.json` (git-ignored) and seeds their records.
4. **Render:** New → Blueprint → this repository. Fill in `DATABASE_URL`, `REDIS_URL`, `AUTH_BASE_URL`, `DEMO_ACCOUNTS` (the whole contents of `.local/hosted-personas.json`) and `LLM_API_KEY` (a Groq key made only for this demo). Render generates `AUTH_SECRET`.
5. **Nightly reset:** in GitHub → Settings → Secrets and variables → Actions, add `DEMO_DATABASE_URL` and `DEMO_REDIS_URL`, then run "Reset hosted demo" once from the Actions tab.

The same app also runs on one Linux VM with `compose.yaml`, systemd (`deploy/campusmorph.service.example`) and Caddy (`deploy/Caddyfile.example`).

</details>

## 15. Project structure

```
src/
  app/
    portal/student/        student pages: attendance, subjects, exams, results, placements,
                           fees, timetable, planner, campus, requests, resources, profile
    portal/student/morph/  the composed view (view.tsx, rendered on Home), actions, the evaluation, and a redirect for old links
    (site)/                signed-in reference: notices, policies, calendar, library, help
    api/                   auth, tasks, task-position, student-files, student-work, health, ready
  morph/                   CampusMorph on the engine: catalog, detect, compose, predict, live-preview, knowledge/
    engine/                domain-free engine core: types, detect primitives, composeWith()
    server/                resolve, llm, snapshot, memory, brief, steps, ai-status
  components/              shell, morph, student, portal, ui
  services/                auth, session, database, redis, clock, env, student-llm
  domain/                  university domain logic
  contracts/               zod contracts
prisma/                    schema (59 models), 18 migrations, seed
scripts/                   env setup, provisioning, seeds, demo:check, contract checks
tests/                     Vitest unit tests; tests/e2e Playwright suites
fixtures/                  university reference data, synthetic records, evaluation sets
deploy/                    Caddyfile and systemd unit examples for a self-hosted demo
render.yaml                Render blueprint for the live demo
```

## 16. Limits and roadmap

Not claimed: real payments, automatic company applications, official attendance or result lifecycles, grade prediction, or a screen-reader audit.

Next, in order:
1. An independent held-out evaluation set, written by someone other than the rules' author.
2. A manual screen-reader pass (the axe audit, keyboard-only test and remembered display settings are done).
3. More steps (requests, campus events).
4. Glance views for tablets (phones have them; tablets show full steps).
