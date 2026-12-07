import Link from "next/link";
import { Suspense, ViewTransition } from "react";
import { cookies, headers } from "next/headers";
import { clientIp } from "../../../../services/auth-ip";
import { after } from "next/server";
import { requirePortalRole } from "../../../../services/portal-session";
import { aiStatus } from "../../../../morph/server/ai-status";
import { horizonLabels, intents, intentIds, steps, type IntentId, type Slots, type StepId } from "../../../../morph/catalog";
import { compose, whatIf, whatIfText, type Device, type Layout, type Preferences } from "../../../../morph/compose";
import { deviceFrom } from "../../../../morph/device";
import { phaseClock } from "../../../../morph/server/ops";
import { decodeSlots, encodeSlots } from "../../../../morph/slots";
import { type Resolution } from "../../../../morph/server/resolve";
import { routeRequest } from "../../../../morph/server/route";
import { readDayClasses } from "../../../../morph/server/day";
import { DayClasses } from "../../../../components/morph/day-classes";
import { readSnapshot, signalsFrom } from "../../../../morph/server/snapshot";
import { writeBrief } from "../../../../morph/server/brief";
import { readDisplay, readHistory, readLearned, readPreferences, recordVisit } from "../../../../morph/server/memory";
import { DISPLAY_COOKIE, displayFromCookie } from "../../../../morph/display";
import { DisplayToggles, RememberDisplay } from "../../../../components/shell/display-settings";
import { learnedNotes } from "../../../../morph/learned";
import { LearnedNote } from "../../../../components/morph/learned-note";
import { StepBody } from "../../../../morph/server/steps";
import { RouteNav } from "../../../../components/morph/route-nav";
import { StepTools } from "../../../../components/morph/step-tools";
import { Feedback } from "../../../../components/morph/feedback";
import { ViewBar } from "../../../../components/morph/view-bar";
import { LayoutWhy } from "../../../../components/morph/layout-why";
import { SourceLink } from "../../../../components/morph/source-link";
import { StepDeck } from "../../../../components/morph/step-deck";
import { pageFor } from "../../../../morph/navigate";
import { redirect } from "next/navigation";
import { ViewSync } from "../../../../components/morph/view-sync";
import { LayoutAnnouncer } from "../../../../components/morph/layout-announcer";
import { GlanceStep } from "../../../../components/morph/glance-step";
import { SaveView } from "../../../../components/morph/save-view";
import { SavedViews } from "../../../../components/student/saved-views";
import { savedViewsAtStep } from "../../../../morph/server/saved-at-step";
import { glanceFor } from "../../../../morph/glance";
import { layoutAnnouncement } from "../../../../morph/announce";
import { TaskSync } from "../../../../components/morph/task-sync";
import { Icon, type IconName } from "../../../../components/ui/icon";
import { NothingFound } from "../../../../components/morph/nothing-found";
import { EnrolmentAnswer, TeacherAnswer } from "../../../../components/morph/enrolment-answer";
import { getDatabase } from "../../../../services/database";
import { answer as answerQuestion } from "../../../../morph/knowledge/search";
import { knowledgeDocs, knownTopics } from "../../../../morph/knowledge";

export const dynamic = "force-dynamic";
export const metadata = { title: "Morph workspace" };

type Params = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const href = (slots: Slots, q: string) => `/portal/student/morph?${new URLSearchParams({ q, s: encodeSlots(slots) })}`;

/** What the student's feedback changed in this layout, measured from the time of this request. */
const learnedNow = (prefs: Preferences, memory: Awaited<ReturnType<typeof readLearned>>, layout: Layout) =>
  learnedNotes(prefs, memory.changes, memory, layout, (id) => steps[id].label, Date.now());

export default async function MorphPage({ searchParams }: { searchParams: Params }) {
  const access = await requirePortalRole("student", "/portal/student/morph");
  const params = await searchParams;
  const q = (one(params.q) ?? "").trim().slice(0, 300);
  const direct = decodeSlots(one(params.s));
  const prior = decodeSlots(one(params.v));
  // A bare page name is plain navigation: no composition, no model call.
  const page = q && !direct ? pageFor(q) : null;
  if (page) redirect(page.href);
  if (!q && !direct) return <MorphHome userId={access.user.id} member={access.active}/>;

  const clock = phaseClock();
  const snapshot = await readSnapshot(access.active, access.user.id);
  clock.lap("records");
  const enrolled = snapshot.attendance.map((a) => ({ code: a.code, title: a.title }));
  // Page names, then enrolment questions ("do I have operating systems?"), then interpretation (routeRequest).
  const routed = direct ? null : await routeRequest({ query: q, prior, userId: access.user.id, clientIp: clientIp(await headers()), enrolled, today: snapshot.today });
  clock.lap("interpret");
  if (routed?.kind === "day") return <DayClasses q={q} day={routed.day} today={snapshot.today} answer={await readDayClasses(snapshot.attendance.map((a) => a.offeringId), routed.day.date, routed.day.weekday)}/>;
  if (routed?.kind === "navigate") redirect(routed.href);
  if (routed?.kind === "teacher") {
    const offeringId = routed.found ? snapshot.attendance.find((a) => a.code === routed.found!.code)?.offeringId ?? null : null;
    const row = offeringId ? await getDatabase().portalOffering.findUnique({ where: { id: offeringId }, select: { faculty: { select: { user: { select: { name: true } } } } } }) : null;
    return <TeacherAnswer q={q} asked={routed.asked} found={routed.found} teacher={row?.faculty.user.name ?? null} offeringId={offeringId} subjects={snapshot.attendance} term={snapshot.fees.term}/>;
  }
  if (routed?.kind === "enrolment") return <EnrolmentAnswer q={q} asked={routed.asked} found={routed.found} subjects={snapshot.attendance} term={snapshot.fees.term}/>;
  const resolution: Resolution = routed?.kind === "resolved" ? routed.resolution
    : { status: "supported", slots: direct!, source: "follow-up", confidence: 1, ms: 0, message: "", notes: [], detection: null as never, choices: [] };

  if (resolution.status !== "supported") return <Clarify q={q} resolution={resolution}/>;
  const slots = resolution.slots;
  const primary = slots.intents[0];
  // An unanswerable question gets its own page instead of an empty step.
  if (primary === "question" && slots.intents.length === 1) {
    const result = answerQuestion(q, await knowledgeDocs(), snapshot.today);
    if (!result.found) return <NothingFound q={q} topic={result.topic} nearby={result.nearby} topics={await knownTopics()}/>;
  }
  const device = deviceFrom((await cookies()).get("cm-device")?.value, await headers());
  const [prefs, memory, savedDisplay] = await Promise.all([readPreferences(access.user.id, primary), readLearned(access.user.id, primary), readDisplay(access.user.id)]);
  const display = savedDisplay ?? displayFromCookie((await cookies()).get(DISPLAY_COOKIE)?.value);
  // Asking for larger text or high contrast keeps it on everywhere until it is turned off (W-062).
  const remember = { ...(slots.textScale === "large" && !display.large ? { large: true } : {}), ...(slots.contrast && !display.contrast ? { contrast: true } : {}) };
  const signals = signalsFrom(snapshot, slots.targetBasisPoints), emptySteps: StepId[] = snapshot.tasks.pending ? [] : ["tasks"];
  const fitDevice: Device = device;
  clock.restart();
  const layout = compose(slots, signals, prefs, fitDevice, emptySteps);
  clock.lap("compose");
  // Server time per phase for the operations panel (F2/F3): counts and milliseconds only.
  after(() => clock.record());
  const brief = writeBrief(snapshot, slots, layout.intents);
  if (!direct) after(() => recordVisit(access.user.id, q, primary));

  const encoded = encodeSlots(slots);
  const toggle = (patch: Partial<Slots>) => href({ ...slots, ...patch }, q);
  const sourceLabel = { rules: "Rule engine", model: "AI interpreter", cache: "AI (cached plan)", "follow-up": "Refined view" }[resolution.source];
  const learned = learnedNow(prefs, memory, layout);

  // A "today" view asked about tomorrow is labelled as tomorrow.
  const dayLabel = (t: string) => slots.horizon === "tomorrow" ? t.replace(/^Today/, "Tomorrow") : t;
  const shape: "answer" | "focus" | "workflow" = primary === "question" || primary === "request_status" ? "answer" : layout.steps.length <= 2 ? "focus" : "workflow";
  const shown = shape === "answer" ? layout.steps.slice(0, 3) : layout.steps;
  const numbered = shape === "workflow";
  const single = shown.length === 1 && slots.only.length === 1;

  const stepSections = shown.map((s, i) => {
    const meta = steps[s.id], next = shown[i + 1];
    const lead = (shape === "answer" && i === 0) || single;
    // Phones get a glance of each step (one figure, one action) with the full step under "More" (C1).
    const glance = shape === "workflow" ? glanceFor(s.id, snapshot, slots) : null;
    return <ViewTransition key={s.id} name={"step-" + s.id}>
      <section id={"step-" + s.id} tabIndex={-1} className={`step ${shape === "workflow" ? `step-${s.size}` : "step-wide"}${lead ? " step-lead" : ""}`} aria-labelledby={`h-${s.id}`} data-step={s.id}>
        {!lead && <header className="step-head">
          {numbered && <span className="step-num">{String(i + 1).padStart(2, "0")}</span>}
          <div><h2 id={`h-${s.id}`}>{shape === "answer" ? steps[s.id].label : dayLabel(s.stage)}</h2>{numbered && <p>{s.why}</p>}</div>
          <StepTools intent={primary} step={s.id} pinned={s.pinned} shown={shown} label={s.stage}/>
        </header>}
        {lead && <h2 id={`h-${s.id}`} className="sr-only">{s.stage}</h2>}
        {glance && <GlanceStep glance={glance} full={"full-" + s.id}/>}
        <div className="step-full" id={"full-" + s.id}>
          <Suspense fallback={<StepSkeleton/>}>
            <StepBody id={s.id} slots={slots} member={access.active} ownerId={access.user.id} snapshot={snapshot} query={q}/>
          </Suspense>
        </div>
        {(!lead || single) && <footer className="step-foot">
          <SourceLink intent={primary} step={s.id} href={meta.source}>Open {meta.sourceLabel}</SourceLink>
          {single && <Link className="text-link" href={toggle({ only: [] })}>Show the full objective</Link>}
          {numbered && (next ? <a className="next" href={"#step-" + next.id}>Next: {next.stage} ↓</a> : <span>End of workflow</span>)}
        </footer>}
      </section>
    </ViewTransition>;
  });

  // A view that becomes the task gets the header strip after loading; the header reserves its space (P-099).
  return <div className={`morph shape-${shape} density-${slots.density}${slots.textScale === "large" ? " text-large" : ""}${slots.contrast ? " contrast-high" : ""} mode-${layout.mode}`} data-task-view={numbered && shown.length > 1 ? "" : undefined}>
    <ViewSync encoded={encoded}/>
    <LayoutAnnouncer message={shape === "answer" ? `${primary === "question" ? "Answer ready" : "Your requests"}: ${shown.map((s) => steps[s.id].label).join(", ")}.` : layoutAnnouncement(dayLabel(layout.title), shown.map((s) => dayLabel(s.stage)), layout.mode === "urgent")}/>
    {Object.keys(remember).length > 0 && <RememberDisplay patch={remember}/>}
    {numbered && shown.length > 1 && <TaskSync owner={access.user.id} title={dayLabel(layout.title)} steps={shown.map((s) => ({ id: s.id, stage: dayLabel(s.stage), source: steps[s.id].source }))}/>}
    <header className="morph-hero">
      <p className="morph-query"><Icon name="spark" width={16} height={16} style={{ color: "var(--signal)", flex: "none" }}/><q>{q}</q></p>
      <ViewTransition name="morph-title"><h1>{shape === "answer" ? (primary === "question" ? "Here’s what I found" : "Your requests") : dayLabel(layout.title)}</h1></ViewTransition>
      {resolution.notes.map((n) => <p key={n} className="notice">{n}</p>)}
      {shape !== "answer" && <SaveView query={q} slots={encoded} suggested={dayLabel(layout.title).slice(0, 40)}/>}
    </header>
    {shape !== "answer" && <ViewBar view={encoded} shown={shown.map((s) => s.id)} inputs={{ signals, prefs, device: fitDevice, empty: emptySteps }}/>}

    <div className={numbered ? "morph-body" : "morph-body morph-single"}>
      {numbered && <aside className="route" aria-label="Workflow and view controls">
        <RouteNav stages={shown.map((s) => ({ id: s.id, stage: dayLabel(s.stage), label: steps[s.id].label }))}/>
        <details className="adjust-view">
          <summary>Adjust view</summary>
          <div className="route-tools">
            <div className="segmented" role="group" aria-label="Density">
              <Link href={toggle({ density: "comfortable" })} aria-pressed={slots.density === "comfortable"} className="ghost-button">Comfortable</Link>
              <Link href={toggle({ density: "compact" })} aria-pressed={slots.density === "compact"} className="ghost-button">Compact</Link>
            </div>
            <DisplayToggles display={display}/>
            <Link className="ghost-button" href={toggle({ urgent: !slots.urgent })} aria-pressed={slots.urgent}>{slots.urgent ? "Calm mode" : "Urgent mode"}</Link>
          </div>
        </details>
      </aside>}

      <div className="morph-flow">
        {learned && <div style={{ gridColumn: "1 / -1" }}><LearnedNote intent={primary} learned={learned}/></div>}
        {layout.mode === "urgent" && <div className="urgent-banner" style={{ gridColumn: "1 / -1" }}><Icon name="pulse"/>The most time-critical step is placed first.</div>}
        {shape === "workflow" && brief.length > 0 && <section className="brief" aria-label="Summary from your records">
          <ul className="brief-lines">{brief.map((line, i) => <li key={i} className={line.tone}>
            <span className="dot" aria-hidden="true"/>
            <span>{line.text.split("**").map((part, j) => j % 2 ? <strong key={j}>{part}</strong> : part)}<Link href={line.href}>{line.source} ↗</Link></span>
          </li>)}</ul>
        </section>}

        {shape === "answer" ? stepSections
          : <StepDeck steps={shown.map((s) => ({ id: s.id, stage: dayLabel(s.stage) }))} initial={device === "mobile" ? "deck" : device === "tablet" ? "panes" : "grid"} className="morph-flow">{stepSections}</StepDeck>}
        {shape === "answer" && shown.length > 1 && <p className="muted" style={{ gridColumn: "1 / -1", margin: 0 }}>Shown with your own records related to the question.</p>}

        <Feedback intent={primary} shown={shown.map((s) => s.id)}/>
        {shape !== "answer" && <div style={{ gridColumn: "1 / -1" }}><LayoutWhy layout={layout} device={device} confidence={resolution.confidence} readBy={[sourceLabel, direct ? null : `${resolution.ms < 1 ? "<1" : resolution.ms} ms`, slots.subject, !single ? horizonLabels[slots.horizon] : null, slots.targetBasisPoints !== 7500 ? `target ${slots.targetBasisPoints / 100}%` : null, slots.skipTomorrow ? "simulating tomorrow’s absence" : null, layout.mode === "urgent" ? "urgent" : null].filter(Boolean).join(" · ")} restore={(d) => toggle({ hide: slots.hide.filter((h) => h !== d), only: [] })} whatIf={whatIf(slots, signals, prefs, fitDevice, emptySteps).map(whatIfText)}/></div>}
      </div>
    </div>
  </div>;
}

function StepSkeleton() {
  return <div className="step-skeleton" style={{ display: "grid", gap: 10, alignContent: "start" }} aria-hidden="true"><div className="skeleton" style={{ height: 18, width: "40%" }}/><div className="skeleton" style={{ height: 64 }}/><div className="skeleton" style={{ height: 64 }}/></div>;
}

function IntentCards() {
  return <div className="intent-cards">{intentIds.filter((i) => i !== "subject_focus" && i !== "request_status").map((id) => <Link key={id} className="intent-card" href={`/portal/student/morph?q=${encodeURIComponent(intents[id].examples[0])}`}>
    <span className="course-code">{intents[id].workflow.length > 1 ? `${intents[id].workflow.length} steps` : "Answer"}</span><b>{intents[id].verb}</b><small>“{intents[id].examples[0]}”</small>
  </Link>)}</div>;
}

const intentIcon: Record<IntentId, IconName> = {
  attendance_recovery: "pulse", exam_prep: "exam", performance: "award", placement: "briefcase", fees: "wallet", week_plan: "calendar",
  today: "clock", coursework: "tasks", campus: "building", subject_focus: "book", question: "info", request_status: "inbox",
};

function Clarify({ q, resolution }: { q: string; resolution: Resolution }) {
  return <div className="morph morph-clarify">
    <header className="morph-hero">
      <p className="morph-query"><Icon name="spark" width={18} height={18} style={{ color: "var(--signal)" }}/><span>You asked <q>{q}</q></span></p>
      <h1>{resolution.status === "unsupported" ? "That’s outside what this workspace can do." : resolution.choices.length >= 2 && resolution.message.startsWith("Your request fits") ? "Which did you mean?" : "Help me aim this."}</h1>
      <p className="morph-summary">{resolution.message}</p>
      <div className="morph-meta"><span className="tag">{resolution.source === "model" ? "AI interpreter" : "Rule engine"}</span>{resolution.status === "clarify" && resolution.confidence > 0 && <span className="tag">Rule confidence {Math.round(resolution.confidence * 100)}%</span>}</div>
    </header>
    {resolution.choices.length > 0 && <section className="clarify" aria-labelledby="clarify-title">
      <h2 id="clarify-title" className="nf-title">Did you mean</h2>
      <ul className="clarify-chips">{resolution.choices.map((id) => <li key={id}><Link href={href({ ...resolution.slots, intents: [id], only: [] }, q)}>
        <span className="service-icon"><Icon name={intentIcon[id]}/></span><span><b>{intents[id].verb}</b><small>{intents[id].summary}</small></span><Icon name="arrow" width={16} height={16}/>
      </Link></li>)}</ul>
    </section>}
    <p className="eyebrow">{resolution.choices.length ? "Or pick another objective" : "Pick an objective"}</p>
    <IntentCards/>
  </div>;
}

async function MorphHome({ userId, member }: { userId: string; member: Parameters<typeof savedViewsAtStep>[0] }) {
  const [history, saved] = await Promise.all([readHistory(userId), savedViewsAtStep(member, userId)]);
  const ai = await aiStatus();
  return <div className="morph">
    <header className="morph-hero">
      <p className="eyebrow">Morph workspace</p>
      <h1>Say what you’re trying to do. The portal rebuilds around it.</h1>
      <p className="morph-summary">Type in the bar above. CampusMorph detects your objective, orders the steps you need, pulls the right components from your own records and links back to every source page. {ai === "on" ? "Rules answer instantly; the AI interpreter handles anything ambiguous." : ai === "offline" ? "The AI interpreter is offline right now, so the local rule engine is answering. Everything below still works." : "The local rule engine is active; add an AI provider key to interpret free-form requests."}</p>
    </header>
    <SavedViews views={saved}/>
    {history.recent.length > 0 && <section><p className="eyebrow">Recent</p><div className="morph-meta">{history.recent.map((r) => <Link key={r.q} className="chip" href={`/portal/student/morph?q=${encodeURIComponent(r.q)}`}>{r.q}</Link>)}</div></section>}
    <section><p className="eyebrow">Objectives it understands</p><IntentCards/></section>
    <p className="reference-note">How accurate is it? <Link href="/portal/student/morph/evaluation">See the held-out evaluation</Link>.</p>
  </div>;
}
