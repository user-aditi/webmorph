import type { IntentId, Slots } from "../catalog";
import type { Snapshot } from "./snapshot";

// Deterministic written brief. Every sentence is computed from recorded data and links to
// the page it came from — the model never writes facts.
export type BriefLine = { tone: "risk" | "warn" | "good" | "info"; text: string; href: string; source: string };

// Rounded down like every attendance figure, so a shortfall never reads as meeting the target.
const pct = (n: number) => n % 1 ? `${(Math.floor(n * 10 + 1e-9) / 10).toFixed(1)}%` : `${n.toFixed(0)}%`;
const rupees = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const inDays = (d: number) => d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : /(s|x|ch|sh)$/.test(word) ? "es" : "s"}`;
const day = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export function writeBrief(s: Snapshot, slots: Slots, focus: IntentId[]): BriefLine[] {
  const lines: BriefLine[] = [];
  const target = slots.targetBasisPoints / 100;
  const subjectOk = (code: string) => !slots.subject || slots.subject === code;
  const want = (i: IntentId) => focus.includes(i);

  if (want("attendance_recovery") || want("subject_focus") || want("today")) {
    const rows = s.attendance.filter((a) => subjectOk(a.code) && a.percent !== null);
    const below = rows.filter((a) => a.percent! < target);
    for (const a of below.slice(0, 3)) {
      const needed = Math.max(0, Math.ceil((target * a.held - 100 * a.attended) / (100 - target)));
      const reachable = needed <= a.future;
      lines.push({ tone: "risk", href: "/portal/student/attendance", source: "Attendance records",
        text: `**${a.code}** is at **${pct(a.percent!)}** (${a.attended}/${a.held}). Reaching ${pct(target)} needs **${plural(needed, "consecutive class")}**${reachable ? ` — ${a.future} remain, so it is still possible.` : ` but only ${a.future} remain this term, so the target can’t be reached.`}` });
    }
    const edge = rows.filter((a) => a.percent! >= target && a.attended * 100 < target * (a.held + 1));
    for (const a of edge.slice(0, 2)) lines.push({ tone: "warn", href: "/portal/student/attendance", source: "Attendance records",
      text: `**${a.code}** is exactly at the line (**${pct(a.percent!)}**). Missing the next class drops it below ${pct(target)}.` });
    if (slots.skipTomorrow) {
      const t = (s.tomorrow ?? []).filter((x) => subjectOk(x.code));
      if (!t.length) lines.push({ tone: "good", href: "/portal/student/timetable", source: "Class schedule", text: "You have **no classes recorded for tomorrow**, so skipping costs nothing. Your next sessions are listed below." });
      else {
        const risky = t.filter((x) => x.percent !== null && x.percent < target + 5);
        lines.push({ tone: risky.length ? "risk" : "info", href: "/portal/student/attendance", source: "Recovery planner",
          text: `Tomorrow has **${t.map((x) => `${x.count} ${x.code}`).join(" + ")}** class${t.reduce((a, x) => a + x.count, 0) === 1 ? "" : "es"}. ${risky.length ? `Skipping hurts **${risky.map((x) => x.code).join(", ")}**, already near or below ${pct(target)}.` : "Your attendance can absorb it — the planner below shows the exact cost."}` });
      }
    }
    if (!below.length && !edge.length && rows.length && want("attendance_recovery")) lines.push({ tone: "good", href: "/portal/student/attendance", source: "Attendance records",
      text: `Every ${slots.subject ? "selected" : "enrolled"} subject is above ${pct(target)}. Lowest: **${rows.sort((a, b) => a.percent! - b.percent!)[0].code}** at **${pct(rows[0].percent!)}**.` });
  }

  if (want("exam_prep") || want("week_plan") || want("subject_focus") || want("today")) {
    const exams = s.exams.filter((e) => subjectOk(e.code));
    const next = exams[0];
    if (next) lines.push({ tone: next.days <= 3 ? "risk" : next.days <= 7 ? "warn" : "info", href: "/portal/student/exams", source: "Exam schedule",
      text: `Next exam: **${next.code} ${next.title}** ${inDays(next.days)}${exams.length > 1 ? `, then ${exams.slice(1, 3).map((e) => `${e.code} ${inDays(e.days)}`).join(" and ")}` : ""}.` });
    else if (want("exam_prep")) lines.push({ tone: "good", href: "/portal/student/exams", source: "Exam schedule", text: "No upcoming exams are scheduled for your enrolled subjects." });
  }

  if (want("exam_prep") || want("coursework") || want("week_plan") || want("subject_focus")) {
    const work = s.assignments.filter((a) => subjectOk(a.code));
    const overdue = work.filter((a) => a.overdue);
    if (overdue.length) lines.push({ tone: "risk", href: "/portal/student/subjects", source: "Coursework", text: `**${plural(overdue.length, "assignment")} overdue** — ${overdue.slice(0, 2).map((a) => `${a.code} “${a.title}”`).join(", ")}.` });
    const upcoming = work.filter((a) => !a.overdue);
    if (upcoming.length) lines.push({ tone: "warn", href: "/portal/student/subjects", source: "Coursework", text: `**${plural(upcoming.length, "assignment")}** still to submit; the earliest is due **${day(upcoming[0].due)}** (${upcoming[0].code}).` });
    else if (!overdue.length && want("coursework")) lines.push({ tone: "good", href: "/portal/student/subjects", source: "Coursework", text: "All recorded assignments are submitted." });
  }

  if (want("performance") || want("placement")) {
    if (s.results.gpa !== null) lines.push({ tone: "info", href: "/portal/student/results", source: "Released results", text: `Recorded CGPA is **${s.results.gpa.toFixed(2)}** across ${s.results.credits} released credits${s.results.backlogs ? `, with **${plural(s.results.backlogs, "backlog")}**` : ", no backlogs"}.` });
    else lines.push({ tone: "warn", href: "/portal/student/results", source: "Released results", text: "Some results are pending or withheld, so an exact CGPA isn’t available yet." });
  }
  if (want("placement")) {
    const p = s.placement;
    lines.push({ tone: p.eligible ? "good" : "warn", href: "/portal/student/placements", source: "Company criteria", text: `You meet the academic criteria for **${p.eligible} of ${p.total}** listed companies${p.unknown ? `; ${p.unknown} can’t be determined from recorded results` : ""}.` });
  }

  if (want("fees") || want("week_plan")) {
    const f = s.fees;
    if (f.balancePaise > 0) lines.push({ tone: f.overdue ? "risk" : "warn", href: "/portal/student/fees", source: "Fee ledger", text: `**${rupees(f.balancePaise)}** outstanding for ${f.term ?? "the current term"}${f.nextDue ? `; earliest due **${day(f.nextDue)}**${f.overdue ? " (overdue)" : ""}` : ""}.` });
    else if (want("fees")) lines.push({ tone: "good", href: "/portal/student/fees", source: "Fee ledger", text: `Nothing is outstanding for ${f.term ?? "the current term"}.` });
  }

  if (want("week_plan") || want("today") || want("exam_prep")) {
    const t = s.tasks;
    if (t.overdue || t.dueSoon) lines.push({ tone: t.overdue ? "warn" : "info", href: "/portal/student/planner", source: "Planner", text: `${t.overdue ? `**${plural(t.overdue, "task")} overdue**` : ""}${t.overdue && t.dueSoon ? " and " : ""}${t.dueSoon ? `**${t.dueSoon}** due this week` : ""} in your planner.` });
  }
  if (want("today")) lines.push({ tone: "info", href: "/portal/student/timetable", source: "Timetable", text: s.classesToday ? `**${plural(s.classesToday, "class")}** on your timetable today.` : "No classes on your timetable today." });

  const order = { risk: 0, warn: 1, info: 2, good: 3 } as const;
  return lines.sort((a, b) => order[a.tone] - order[b.tone]).slice(0, slots.density === "compact" ? 3 : 5);
}
