import type { IntentId } from "./catalog";

/** What prediction may look at: counts and dates from the student's own snapshot, and their request history. */
export type PredictContext = {
  lowAttendance: { code: string; percent: number } | null;   // lowest subject below 75 %
  tomorrowLow: boolean;                                       // that subject has a class tomorrow
  exam: { code: string; days: number } | null;               // the next exam
  overdueAssignments: number;
  fees: { overdue: boolean; dueInDays: number | null };
  overdueTasks: number;
  classesToday: number;
};
export type PredictHistory = { frequent: { intent: IntentId; count: number }[]; recent: { q: string; intent: IntentId }[] };
export type Prediction = { q: string; intent: IntentId; reason: string; score: number };

/**
 * Ranked request suggestions, each with the reason it is suggested. Deterministic: records that need attention
 * first (an exam within a week, attendance below 75 %, overdue work or fees), then the time of day and week, then
 * how often the student asks for each objective. Every suggestion is a phrasing the rules resolve on their own.
 */
export function predict(ctx: PredictContext, history: PredictHistory, clock: { hour: number; weekday: number }, limit = 4): Prediction[] {
  const out: Prediction[] = [];
  const add = (q: string, intent: IntentId, reason: string, score: number) => out.push({ q, intent, reason, score });

  if (ctx.exam && ctx.exam.days <= 7)
    add(`Prepare me for my ${ctx.exam.code} exam`, "exam_prep", ctx.exam.days <= 1 ? `${ctx.exam.code} exam ${ctx.exam.days === 0 ? "today" : "tomorrow"}` : `${ctx.exam.code} exam in ${ctx.exam.days} days`, 4 + (7 - ctx.exam.days) / 7);
  if (ctx.lowAttendance && ctx.tomorrowLow)
    add("Can I skip tomorrow?", "attendance_recovery", `${ctx.lowAttendance.code} is at ${ctx.lowAttendance.percent.toFixed(1)}% and has a class tomorrow`, 3.6 + (75 - ctx.lowAttendance.percent) / 100);
  else if (ctx.lowAttendance)
    add(`How do I recover my attendance in ${ctx.lowAttendance.code}?`, "attendance_recovery", `${ctx.lowAttendance.code} is at ${ctx.lowAttendance.percent.toFixed(1)}%, below 75%`, 3.4 + (75 - ctx.lowAttendance.percent) / 100);
  if (ctx.overdueAssignments)
    add("Which assignment is due first?", "coursework", `${ctx.overdueAssignments} assignment${ctx.overdueAssignments === 1 ? "" : "s"} overdue`, 3.2 + Math.min(ctx.overdueAssignments, 5) / 10);
  if (ctx.fees.overdue) add("How much fee is pending?", "fees", "A fee payment is overdue", 3.1);
  else if (ctx.fees.dueInDays !== null && ctx.fees.dueInDays <= 14) add("How much fee is pending?", "fees", ctx.fees.dueInDays <= 1 ? "Fees due by tomorrow" : `Fees due in ${ctx.fees.dueInDays} days`, 2.4);

  // Time of day and week.
  if (clock.hour < 11 && ctx.classesToday) add("Plan my day", "today", `Morning, ${ctx.classesToday} class${ctx.classesToday === 1 ? "" : "es"} today`, 2.2);
  if (clock.hour >= 18) add("What are my classes tomorrow?", "today", "Evening: get ready for tomorrow", 2);
  if (clock.weekday === 0 || clock.weekday === 1) add("Plan my week", "week_plan", clock.weekday === 0 ? "Sunday: plan the week ahead" : "Start of the week", 2.1);
  if (ctx.overdueTasks) add("Plan my week", "week_plan", `${ctx.overdueTasks} task${ctx.overdueTasks === 1 ? "" : "s"} overdue in your planner`, 2.3);

  // Habit: objectives asked for more than once. Merges into a suggestion already made for that objective.
  for (const f of history.frequent) {
    if (f.count < 2) continue;
    const bonus = Math.min(f.count, 10) / 10;
    const same = out.filter((p) => p.intent === f.intent);
    for (const p of same) { p.score += bonus; p.reason += ` · you asked ${f.count} times`; }
    if (same.length) continue;
    const last = history.recent.find((r) => r.intent === f.intent);
    if (last) add(last.q, f.intent, `You ask this often (${f.count} times)`, 1 + bonus);
  }

  // Starting points when little is known.
  for (const [q, intent] of [["Plan my week", "week_plan"], ["Prepare me for my next exam", "exam_prep"], ["What is my CGPA?", "performance"], ["Am I eligible for placements?", "placement"]] as const)
    add(q, intent, "A good place to start", 0.1);

  // One suggestion per objective, best first.
  const best = new Map<IntentId, Prediction>();
  for (const p of out.sort((a, b) => b.score - a.score)) if (!best.has(p.intent)) best.set(p.intent, p);
  return [...best.values()].slice(0, limit);
}

export type Attention = { key: string; intent: IntentId; q: string; headline: string; action: string };

/**
 * What Home should lead with before the student asks (document 32 D2): only records past a stated threshold, most
 * pressing first. An exam within 3 days; attendance below 75 % in a subject with a class tomorrow; an overdue fee.
 * Each key names the situation, so dismissing one does not hide a different one later.
 */
export function attentionFor(ctx: PredictContext): Attention[] {
  const out: (Attention & { rank: number })[] = [];
  if (ctx.exam && ctx.exam.days <= 3) {
    const when = ctx.exam.days === 0 ? "today" : ctx.exam.days === 1 ? "tomorrow" : `in ${ctx.exam.days} days`;
    out.push({ key: `exam:${ctx.exam.code}`, intent: "exam_prep", q: `Prepare me for my ${ctx.exam.code} exam`, headline: `Your ${ctx.exam.code} exam is ${when}`, action: "Open exam preparation", rank: 3 - ctx.exam.days / 10 });
  }
  if (ctx.lowAttendance && ctx.tomorrowLow)
    out.push({ key: `attendance:${ctx.lowAttendance.code}`, intent: "attendance_recovery", q: "Can I skip tomorrow?", headline: `${ctx.lowAttendance.code} is at ${ctx.lowAttendance.percent.toFixed(1)}% and you have it tomorrow`, action: "Open recovery plan", rank: 2 + (75 - ctx.lowAttendance.percent) / 100 });
  if (ctx.fees.overdue)
    out.push({ key: "fees:overdue", intent: "fees", q: "How much fee is pending?", headline: "A fee payment is overdue", action: "Open fee plan", rank: 1 });
  return out.sort((a, b) => b.rank - a.rank).map(({ rank: _, ...a }) => a); // eslint-disable-line @typescript-eslint/no-unused-vars
}

/** The prediction context from the student's snapshot (numbers, codes and dates only). */
export function predictContext(s: {
  today: string; attendance: { code: string; percent: number | null }[]; exams: { code: string; days: number }[];
  assignments: { overdue: boolean }[]; fees: { overdue: boolean; nextDue: string | null; balancePaise: number };
  tasks: { overdue: number }; classesToday: number; tomorrow: { code: string }[];
}): PredictContext {
  const low = s.attendance.filter((a) => a.percent !== null && a.percent < 75).sort((a, b) => a.percent! - b.percent!)[0];
  const days = (iso: string) => Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(s.today + "T00:00:00Z")) / 86400000);
  return {
    lowAttendance: low ? { code: low.code, percent: low.percent! } : null,
    tomorrowLow: !!low && s.tomorrow.some((t) => t.code === low.code),
    exam: s.exams[0] ? { code: s.exams[0].code, days: s.exams[0].days } : null,
    overdueAssignments: s.assignments.filter((a) => a.overdue).length,
    fees: { overdue: s.fees.overdue, dueInDays: s.fees.balancePaise && s.fees.nextDue ? days(s.fees.nextDue) : null },
    overdueTasks: s.tasks.overdue,
    classesToday: s.classesToday,
  };
}

/** The hour and weekday in India (the portal's time zone). */
export function indiaClock(now = new Date()) {
  const hour = Number(now.toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" })) % 24;
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(now.toLocaleString("en-US", { weekday: "short", timeZone: "Asia/Kolkata" }));
  return { hour, weekday };
}
