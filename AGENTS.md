# CampusMorph project instructions

## Engineering notes

Maintain docs/engineering/ during every implementation session, as requested by the user.

- Read 00-INDEX.md and the latest work/problem entries before starting.
- Update 02-WORK-LOG.md with completed changes and the next concrete step.
- Add consequential decisions to 03-DECISIONS.md with reason and consequences.
- Track problems in 04-PROBLEMS.md using OPEN, IN_PROGRESS, RESOLVED or DEFERRED. Preserve the original problem and record resolution evidence.
- Record checks in 05-VERIFICATION.md; distinguish passed, failed, blocked and not run.
- Update 06-FLOWS.md when an implemented flow changes.
- Use consecutive W-, E-, P- and V- IDs in each log. Do not renumber history.
- Keep entries crisp. Use the user's Asia/Calcutta date. Never log secrets, raw private prompts or private records.
- Link existing planning decisions in docs/10-DECISIONS-AND-BACKLOG.md rather than duplicate them.
- Clearly distinguish planned work from implemented and verified behavior.
- Keep docs/10-DECISIONS-AND-BACKLOG.md phase checkboxes aligned with actual completion.

## Design direction

The UI is being rebuilt in phases from the user's UI plan artifact: docs/34-UI-REBUILD-PLAN.md (W-094, E-119). Its shell (one bar with section menus and the Ask pill, tablet chips, phone island and sheets, floating task pill, animated logo) supersedes the header, tab ribbon, drawer and tab bar described below; the rest of this paragraph stands until a later phase replaces it.

The current direction is docs/27-STATUS-ARCHITECTURE-AND-ROADMAP.md (W-040, E-055–E-059). Its "Atelier" design system has ink on warm paper, one signal orange, Fraunces/Geist, light theme only, top navigation only with no rail, a two-tier header with a centred tab ribbon above the search band, which is the main control (live intent preview, AI state as a dot on its corner, page-aware suggestions in its popover; bare page names navigate without composing; it always starts a new task and clears on navigation), follow-ups through a sticky view dock on composed views (Dashboard · Refine), no floating Ask Morph button, and a mobile drawer and tab bar (W-043–W-044, W-048–W-049, E-060–E-062, E-067, E-069, E-072). This supersedes the copper/D-026/D-027 styling. Every request, from any page, composes on Home itself at `/portal/student?q=…`; `/portal/student/morph` only forwards old links, and the student can arrange Home (move, pin, hide, view, reset; W-099, E-123, superseding the separate workspace of W-050/E-073). Refine is its own card at the top of a composed view's right column, above Save view; Home has no separate continue card, its task pill says "Resume where you left off" and its cross ends the task, while on the task's own view the pill has Back, Next and Home but no cross (W-100, E-124). Composed views end with one "Why this layout?" disclosure, single-action requests compose one step, rank arrows save an explicit order, and steps lay out as a deck, panes or grid by page width (W-049, E-070–E-071). Both share rules first, then the cached Groq model filling typed slots only, deterministic `compose()`, a code-written brief linked to source pages, a staged route stepper for workflows, extractive sourced answers for policy/calendar questions and request status (`src/morph/knowledge`), and Redis-backed preference memory. Reuse page components as morph steps rather than duplicating them. Do not restore the removed `/api/student-intent`, `/api/morph`, workspace/services/academics/personal pages or `src/engine`. Saved workspaces remain open; the held-out evaluation and clarify chips exist (W-052, `/portal/student/morph/evaluation`; rules 73.3 %, rules then model 86.7 %, model alone 83.3 %, V-080); do not report presentation as domain completion.

## Product boundaries

Institution-neutral software, solo project with no deadline. Current priority is CampusMorph: one authenticated student portal covering attendance, academics, exams, placements, finances and campus life. WebMorph is the reusable adaptive interface engine. See docs/22-CAMPUSMORPH-STUDENT-SCOPE.md and D-025: this supersedes conflicting public university/multi-role priorities in docs/11–21. Do not add separate faculty/staff/admin portals or restore public discovery. The user explicitly authorized the bounded student LLM interpretation/composition layer now (D-029/docs/26, W-039), superseding the earlier wait for every manual-module gate. Model input is request text and typed prior preferences only; private records remain server-bound. Complete remaining manual journeys and measured provider evaluation before broader private-record inference or saved layouts. Preserve schema/migration history and supporting reference relationships without exposing management interfaces. Public/reference facts require provenance. Use natural names and ordinary UI language. Keep one clear demonstration disclosure and internal provenance; never claim invented affiliations, approvals or real private identities. Login identifies the user; server-owned student membership and ownership authorize actions. AI interprets intent; deterministic code controls permissions, calculations, transitions and rendering.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
