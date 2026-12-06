# CampusMorph

**A student portal that reconfigures itself around what the student is trying to do.**

Type *"can I skip tomorrow?"*, *"plan my week"* or *"show my fees"* and CampusMorph composes a task-specific workspace: the right page components, in the right order, with the reasons shown. CampusMorph is the application; **WebMorph** is the reusable intent-driven interface engine underneath it.

> Demonstration university · sample records · not an official institutional service. All three example students are authored data; no real student is represented.

| | |
|---|---|
| Challenge | *WebMorph: interfaces that reconfigure around user intent* |
| Track | Web Development |
| Stack | Next.js 16.5 · React 19.3 · TypeScript 5.9 · PostgreSQL 17 + Prisma 7 · Redis 7.4 · Better Auth · zod · Groq (optional) |
| Status | Runs locally; a free public demo (Render + Neon + Upstash) is prepared but not yet deployed ([section 13](#13-hosting-a-restricted-demo)) |

---

## Contents

1. [The problem](#1-the-problem)
2. [What CampusMorph does](#2-what-campusmorph-does)
3. [System architecture](#3-system-architecture)
4. [How one request flows](#4-how-one-request-flows)
5. [The Morph engine](#5-the-morph-engine)
6. [Data model](#6-data-model)
7. [Security and the AI data boundary](#7-security-and-the-ai-data-boundary)
8. [Performance and resilience](#8-performance-and-resilience)
9. [Engineering decisions](#9-engineering-decisions)
10. [Quality and evaluation](#10-quality-and-evaluation)
11. [Run it locally](#11-run-it-locally)
12. [Configuration](#12-configuration)
13. [Hosting a restricted demo](#13-hosting-a-restricted-demo)
14. [Project structure](#14-project-structure)
15. [Limits and roadmap](#15-limits-and-roadmap)

---

## 1. The problem

Student portals are organised by department, not by task. To answer *"can I skip tomorrow?"* a student opens attendance, the timetable, the calendar and a planner, and then does the arithmetic by hand. Every student sees the same static dashboard, whatever their records say, so urgent things (attendance below 75 %, an overdue fee, an exam in three days) sit beside trivia.

**Target users:** university students (primary) and institutions that run a student portal (secondary).

## 2. What CampusMorph does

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
| Component prioritisation | Explainable score: relevance 0.45 · workflow 0.25 · urgency from records 0.15 · learned preference 0.10 · device fit 0.05 |
| Task-specific navigation | Numbered route stepper, "Next: …" handoffs, a task strip with Back/Next that follows the student across pages |
| Real-time transformation | Live intent preview while typing; follow-ups in the Refine dock re-rank the view before Enter; view transitions between layouts |
| Feedback and adaptation | Pin, hide, reorder and "Helpful?" write per-user memory; the next view says what changed and why, with undo |
| Questions | Extractive answers quoted from published policies, calendar and notices, with a source link (the model never writes facts) |
| Device fit | Steps lay out as a swipeable deck on phones, panes on tablets, a grid on desktop |

**Same words, different student.** *"plan my week"* for Aarav (CS2101 attendance below 75 %) leads with *Needs attention*; for Ananya (attendance on track) it leads with deadlines and placements. The layout comes from the records, not a template.

## 3. System architecture

```mermaid
flowchart LR
  subgraph Browser
    SB["Search band<br/>detect() per keystroke<br/>live intent preview"]
    DOCK["View dock · Refine<br/>live re-rank before Enter"]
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
    PG[("PostgreSQL 17<br/>Prisma 7 · 58 models")]
    RD[("Redis 7.4<br/>caches · limits · memory")]
    LLM["Groq API<br/>gpt-oss-20b<br/>text + typed slots only"]
  end

  SB -- "GET /portal/student/morph?q=" --> AUTH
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

**Roles of each store.** PostgreSQL is the only source of truth for records. Redis is an accelerator (plan cache, snapshot cache, per-student model limit, preference memory, AI breaker); every read has a 300 ms fallback. The sign-in limits and the AI budget live in PostgreSQL. Measured with Redis unreachable: every page and composed view still rendered (80–180 ms locally), but learning, "Continue where you left off", the caches, the breaker and the per-student model limit pause until it returns. The model is optional: with `LLM_ENABLED=false` every scripted demo request still works on rules.

## 4. How one request flows

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant S as Next.js server
  participant P as PostgreSQL
  participant R as Redis
  participant G as Groq (optional)

  B->>B: detect(query) on each keystroke → preview
  B->>S: GET /portal/student/morph?q=…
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

## 5. The Morph engine

The engine core lives in `src/morph/engine` and knows nothing about students: a domain supplies a catalogue, its words and live signals, and the engine detects and composes. CampusMorph is one domain; a payments operations console, the brief's "failed transactions" example, is composed by the same code in `tests/engine-domain.test.ts`.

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
score(step) = 0.45·relevance + 0.25·workflow + 0.15·urgency + 0.10·preference + 0.05·device
```

Urgency comes from records (exam within a week, attendance below 75 %, fees due). Pins and a saved order override the score. *Why this layout?* at the bottom of every composed view lists each step's score.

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

## 6. Data model

58 Prisma models across 18 additive migrations. The student-facing core:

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

## 7. Security and the AI data boundary

**Login identifies; server-owned student membership authorizes.** AI interprets intent; deterministic code controls permissions, calculations, transitions and rendering.

| What the model receives | What never leaves the server |
|---|---|
| The request text | Attendance, grades, fees, tasks, files |
| Prior typed slots (intents, horizon, density…) | Student IDs, cookies, auth headers |
| Today's date and a static instruction | Database records of any kind |

- **Authentication:** Better Auth email/password sessions. On a demo host the general sign-up endpoint returns 404; the one-click example sign-in keeps their passwords on the server. Optional demo visitor sign-up (`DEMO_SIGNUP=true`) creates only a student with a private copy of an example student's records, limited per address and in total, and removed nightly; the session token is set as an HttpOnly cookie only.
- **Authorization:** every student page and API requires active student membership; queries are owner-scoped; cross-student access is blocked and tested.
- **Requests:** CSRF origin and `sec-fetch-site` checks on mutations; sign-in limits; per-account and per-address model limits; 5 wrong passwords lock an account for 15 minutes.
- **Hostile input:** `v=`/`s=` view slots are zod-validated with unknown keys rejected, so a forged link cannot add steps or owners. XSS in requests is escaped.
- **Headers:** a nonce-based `Content-Security-Policy` per page, `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS over HTTPS, no `X-Powered-By`.
- **Secrets:** only in git-ignored `.env`; provider keys are tracked by short hash and never logged.
- **Provider keys:** rotate any key that has been shared outside `.env`, and delete old keys at the provider; replacing a key in `.env` alone does not make a leaked key useless.

## 8. Performance and resilience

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

## 9. Engineering decisions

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
| The top bar starts tasks; the dock refines them | Clear difference between a new task and a follow-up |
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

## 10. Quality and evaluation

| Check | Latest result |
|---|---|
| Unit tests (Vitest) | 308 passing |
| Browser tests (Playwright, desktop and phone) | 53 passing, 7 skipped by design |
| Accessibility (axe-core) | 17 student pages and sign-in at 390 and 1440 px: no serious or critical violations; keyboard-only journey passes |
| Typecheck, lint, contract check, production build | Passing |
| Layout crawl (earlier run, not repeated since) | 41 pages × 11 widths (320–2560 px): no overflow, console or HTTP errors |
| Security probes | Cross-student access, CSRF origin, anonymous access, oversized input, XSS, hostile Morph parameters, injected script under the CSP, account lockout: all blocked or escaped |

**Held-out intent evaluation (120 requests), objective accuracy:**

| Router | Accuracy |
|---|---|
| Rules alone | 73.3 % (95 % range 65–80) |
| Model alone (gpt-oss-20b) | 83.3 % (75–89) |
| **Rules then model (shipped)** | **86.7 % (79–92)** |

Re-measured without budget contention; the model-alone figure rose from 78.7 %. Rules then model and model alone overlap within their ranges, but the model alone fails every single-action task (0/8), so rules stay first. The results page, with every run, is in the app at `/portal/student/morph/evaluation`. The set was written by the rules' author; an independent set is still to do.

CI (`.github/workflows/ci.yml`) runs migrate, seed, lint, typecheck, contract check, unit tests, build and Playwright against Postgres and Redis service containers on every push.

## 11. Run it locally

Requirements: Node 22.13+ (or 24), Docker Desktop with Linux containers.

```powershell
npm ci --include=optional
npm run env:setup          # writes .env with generated secrets, never overwrites an existing one
npm run infra:up           # Postgres 17 and Redis 7.4 on loopback
npm run db:generate
npm run db:migrate
npm run db:seed
npm run portal:provision   # example students; credentials go to git-ignored .local/personas.json
npm run portal:seed-work
node node_modules/tsx/dist/cli.mjs scripts/seed-result-components.ts
npm run dev
```

Open <http://127.0.0.1:3000>. Set `DEMO_SIGN_IN=true` in `.env` (and restart) to get one-click buttons for the three example students on the sign-in page. Without it, sign in with the emails and passwords that `portal:provision` wrote to `.local/personas.json`. Your clone has its own database and its own generated passwords; nothing is shared with the hosted demo.

Before a presentation:

```powershell
npm run build
npm start
npm run demo:check -- --reset
```

`demo:check` verifies Postgres, Redis, each student's story precondition, the AI interpreter and the server, and prints the scripted URLs. `--reset` clears sign-in counters, the AI breaker and the example students' Morph memory, so nothing learned in a rehearsal leaks into the demo. It prints no credentials.

Sign in as Aarav in one browser profile and Ananya in another before starting; sessions last a day. Every scripted step below also works with `LLM_ENABLED=false`.

### The 90-second demo

| Time | Do | Say |
|---|---|---|
| 0:00 | Aarav's Home, default view. | "A normal student dashboard: attendance, exams, CGPA, fees, today, tasks, calendar, notices." |
| 0:08 | Click the top bar and type **show my fees** slowly. Don't press Enter yet. | "As I type, the dropdown shows the detected objective and its steps. That runs in the browser, on the same deterministic code as the server." |
| 0:20 | Press **Enter**. | "The workspace is built around the task: the fee summary, then the ledger, each linked to its source page. *Why this layout?* shows the score behind every step." |
| 0:32 | In the dock under the header, type **also show my exams**. Note the "Will change: Adds Exam preparation" preview, then press Enter. | "The top bar always starts a new task. Follow-ups happen in this dock and refine the current view." |
| 0:40 | Click **Dashboard** in the dock, then type **plan my week** and press Enter. | "Aarav's records flag CS2101 attendance below 75 %, so *Needs attention* is added ahead of the plan, with the reason shown." |
| 0:55 | Switch to Ananya's window and run **plan my week**. | "Same words, different student. Her attendance is healthy, so the plan starts with deadlines." |
| 1:08 | Type **what is the attendance policy?** and press Enter. | "Questions get an extractive answer quoted from the published policy, with a source link. The model never writes facts." |
| 1:18 | Point at the dot on the search bar's corner. | "It shows whether the AI interpreter is on. If the provider fails, a breaker switches to local rules for two minutes and the dot turns orange." |
| 1:25 | Optional: type **I want to upload my resume**, then narrow the window to phone width. | "A single job gets a single step. On a phone the same steps become a deck you swipe through." |

Backup requests: **can I skip tomorrow** (Aarav, attendance recovery with tomorrow's classes), **how am I doing** (Aarav, performance and placement eligibility), **show everything urgent in large text** (any student).

| If | Then |
|---|---|
| Sign-in says "too many attempts" | Wait 60 s, or run `npm run demo:check -- --reset`. Behind a proxy set `AUTH_TRUSTED_IP_HEADER`. |
| The AI provider is slow or down | Nothing to do: the breaker routes to rules and the dot turns orange. |
| Redis is down | Pages and Morph still work; memory, caches and the breaker are off. Restart with `npm run infra:up`. |
| A story precondition warns in `demo:check` | Set `DEMO_DATE`, re-run `npm run portal:seed-work`, or use the backup requests. |

### The three example students

| Student | Story | Shows |
|---|---|---|
| Aarav | B.Tech CSE, sem 3, six subjects. CS2101 and CS2102 below 75 %, two assignments overdue, CGPA 7.59, fees due 15 Dec, one placement application | Urgency changes the layout; attendance recovery; coursework |
| Ananya | B.Tech ECE, sem 5. 89–98 % attendance, CGPA 9.55, fees cleared, interviewing | The same request composes differently: deadlines and placements lead |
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

Browser tests need a build, running infrastructure and Chromium (`npx playwright install chromium`). They use a separate `_e2e` database and are pinned to `DEMO_DATE=2026-12-05`.

## 12. Configuration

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
| `DEMO_SIGN_IN` | One-click example sign-in (local, or a restricted demo host) |
| `DEMO_ACCOUNTS` | Hosted demo only: the JSON of `.local/hosted-personas.json`, read by the server for one-click sign-in |
| `DEMO_SEED_REMOTE` | Set to `true` for a single command to let the demo scripts write to the hosted demo database |
| `DEMO_DATE` | Fix the academic date (YYYY-MM-DD) so the example term never goes stale |
| `DEMO_HOST` | Allow a public HTTPS origin with the general sign-up refused |
| `DEMO_SIGNUP` | Demo visitor sign-up at `/signup`, starting from a copy of an example student (demo host or loopback only); `DEMO_SIGNUP_PER_IP_HOUR`, `DEMO_SIGNUP_MAX` |

## 13. Hosting a restricted demo

A public link for evaluators, with no cloning. The three example students (Aarav, Ananya, Kabir) are the only ready accounts and sign in with one click. An evaluator can also create their own account and pick which of the three situations to start from; they get a private copy of that student's records. The AI interpreter is on, behind per-visitor limits. A nightly job deletes visitor accounts and puts the three students back to their seeded state. Prepared and tested locally; not deployed yet.

### Free stack

| Piece | Service (free plan) | Role |
|---|---|---|
| App | [Render](https://render.com) web service, deployed from GitHub on every push to `main` (`render.yaml`) | Runs `next start` over HTTPS at `https://<name>.onrender.com` |
| Database | [Neon](https://neon.tech) PostgreSQL | Records; 0.5 GB is plenty |
| Cache | [Upstash](https://upstash.com) Redis | Plan cache, memory, limits (the app still works if it is unreachable) |
| AI | [Groq](https://console.groq.com) API key (free tier) | Interprets requests the rules are unsure about |
| Nightly reset | GitHub Actions (`.github/workflows/demo-reset.yml`) | Deletes visitor accounts, removes what visitors added and re-seeds the example students |

What the code enforces on a demo host (`DEMO_HOST=true`):
- `AUTH_BASE_URL` may be a public origin, but only over `https:`.
- `/api/auth/sign-up/email` returns 404, and only sign-in, sign-out and the session are reachable under `/api/auth`.
- Only the three students can sign in. The teaching staff exist as records (they teach the class groups and post updates) with no password.
- With `DEMO_SIGNUP=true`, `/signup` creates a visitor account. The visitor picks Aarav's, Ananya's or Kabir's situation and gets their own student in that class with a private copy of that student's attendance marks, marks, results, fees, seeded tasks and placement entries. Nobody else sees it. Limits: 3 sign-ups per address per hour (`DEMO_SIGNUP_PER_IP_HOUR`), 200 visitor accounts in total (`DEMO_SIGNUP_MAX`); emails are not verified.
- AI limits, all in PostgreSQL: the site-wide provider budget (`LLM_REQUESTS_PER_MINUTE`/`_PER_DAY`, 10 and 300 in `render.yaml`), then per account 5 a minute and 40 a day, and per address 10 a minute and 80 a day (`AI_PER_*`). Over any limit the rules answer instead; nothing fails.
- With `DEMO_SIGN_IN=true` the sign-in page shows the three example students. The browser sends only which student; the server signs in with the password from `DEMO_ACCOUNTS`, and only for requests from its own origin.
- The demo scripts write to a non-local database only when `DEMO_SEED_REMOTE=true` is set, and never in production mode.

### Steps

1. **Neon:** create a project (region near you, e.g. Singapore). Copy the connection string with connection pooling **off** (the direct one, without `-pooler`); it ends in `?sslmode=require`.
2. **Upstash:** create a Redis database and copy its `rediss://` URL.
3. **Fill the database from your computer** (PowerShell, in the project folder; the variables last only for this terminal):
   ```powershell
   $env:DATABASE_URL="<Neon connection string>"
   $env:REDIS_URL="<Upstash rediss:// URL>"
   $env:AUTH_BASE_URL="https://campusmorph.onrender.com"
   $env:DEMO_HOST="true"
   $env:DEMO_DATE="2026-12-03"
   $env:DEMO_SEED_REMOTE="true"
   npm run demo:hosted-setup
   ```
   This runs the migrations and the university seed, creates the three students with new passwords (the teaching staff get no password), and seeds their records. The passwords go to `.local/hosted-personas.json` (git-ignored, separate from your local `personas.json`). Close the terminal afterwards.
4. **Render:** New → Blueprint → connect this GitHub repository. Render reads `render.yaml` and asks for:
   - `DATABASE_URL`: the Neon string; `REDIS_URL`: the Upstash URL;
   - `AUTH_BASE_URL`: `https://<service-name>.onrender.com` (if Render gives the service a different address, update this and redeploy);
   - `DEMO_ACCOUNTS`: paste the whole contents of `.local/hosted-personas.json`;
   - `LLM_API_KEY`: a Groq key made only for this demo (optionally more in `LLM_API_KEYS`, comma separated).

   `AUTH_SECRET` is generated by Render. Every later push to `main` redeploys and applies new migrations.
5. **Nightly reset:** in GitHub → Settings → Secrets and variables → Actions, add secrets `DEMO_DATABASE_URL` (Neon) and `DEMO_REDIS_URL` (Upstash). Run "Reset hosted demo" once from the Actions tab to check it. You can run the same reset locally with the step 3 variables and `npm run demo:reset`.

### Things to know

- The free Render service sleeps after 15 minutes without visits; the next visit takes about a minute to wake it.
- Everyone using the one-click buttons shares those three accounts, so they see each other's tasks, uploads and requests until the nightly reset. An evaluator who wants a clean copy creates their own account. Uploads are limited to PDF and DOCX and are always downloaded, never opened inline.
- Visitor accounts and everything in them are deleted every night, so say so to evaluators.
- If the Groq key is missing or the budget runs out, every scripted request still works on the rules; the dot on the search bar shows the AI state.
- GitHub pauses scheduled workflows after 60 days without repository activity; re-enable it from the Actions tab.
- Keep the demonstration disclosure visible: the footer's "About this demo" and the "Demo date" label.

### Alternative: your own server

The same app runs on one Linux VM with Postgres and Redis from `compose.yaml`, `next start` under systemd (`deploy/campusmorph.service.example`) and Caddy for HTTPS (`deploy/Caddyfile.example`). Clone the repository, run `npm ci --include=optional` and `npm run env:setup`, set `AUTH_BASE_URL=https://<your-domain>`, `DEMO_HOST=true`, `DEMO_SIGN_IN=true`, `DEMO_SIGNUP=true`, `LLM_ENABLED=true` with `LLM_API_KEY`, `DEMO_DATE` and `AUTH_TRUSTED_IP_HEADER=x-forwarded-for` in `.env`, then follow [Run it locally](#11-run-it-locally) from `infra:up` and `npm run build`. Because the database is local there, no `DEMO_SEED_REMOTE` or `DEMO_ACCOUNTS` is needed.

## 14. Project structure

```
src/
  app/
    portal/student/        student pages: attendance, subjects, exams, results, placements,
                           fees, timetable, planner, campus, requests, resources, profile
    portal/student/morph/  the composed workspace (page, actions, loading, evaluation)
    (site)/                signed-in reference: notices, policies, calendar, library, help
    api/                   auth, tasks, task-position, student-files, student-work, health, ready
  morph/                   CampusMorph on the engine: catalog, detect, compose, predict, live-preview, knowledge/
    engine/                domain-free engine core: types, detect primitives, composeWith()
    server/                resolve, llm, snapshot, memory, brief, steps, ai-status
  components/              shell, morph, student, portal, ui
  services/                auth, session, database, redis, clock, env, student-llm
  domain/                  university domain logic
  contracts/               zod contracts
prisma/                    schema (58 models), 18 migrations, seed
scripts/                   env setup, provisioning, seeds, demo:check, contract checks
tests/                     Vitest unit tests; tests/e2e Playwright suites
fixtures/                  university reference data, synthetic records, evaluation sets
deploy/                    Caddyfile and systemd unit examples for a self-hosted demo
render.yaml                Render blueprint for the free hosted demo
```

## 15. Limits and roadmap

Not claimed: real payments, automatic company applications, official attendance or result lifecycles, grade prediction, a public deployment, or a screen-reader audit.

Next, in order:
1. An independent held-out evaluation set, written by someone other than the rules' author (the clean rerun is done).
2. A manual screen-reader pass (the axe audit, keyboard-only test and remembered display settings are done).
3. Named saved workspaces.
4. More steps (requests, campus events) and preference decay.
5. Deploying the hosted demo described in section 13.
