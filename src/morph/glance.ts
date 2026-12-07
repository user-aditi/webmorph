import type { Slots, StepId } from "./catalog";
import type { Snapshot } from "./server/snapshot";
import { assignmentHref } from "./links";
import { formatCharge } from "../contracts/portal-work";

/**
 * The phone variant of a step (document 32 C1): one figure from the student's own records, one sentence and one
 * action, instead of a squeezed table. Built only from the numbers already in the snapshot, so it costs no query.
 * Steps without a meaningful single figure return null and keep their full view on every device.
 */
export type Glance = { figure: string; text: string; tone: "risk" | "warn" | "good" | "info"; action: { label: string; href: string } };

const shortDate = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const pct = (n: number) => `${Math.round(n)}%`;
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export function glanceFor(id: StepId, s: Snapshot, slots: Slots): Glance | null {
  const target = slots.targetBasisPoints / 100;
  const subjects = s.attendance.filter((a) => a.percent !== null && (!slots.subject || a.code === slots.subject));
  const lowest = [...subjects].sort((a, b) => a.percent! - b.percent!)[0];
  switch (id) {
    case "standing": {
      if (!lowest) return null;
      const below = subjects.filter((a) => a.percent! < target).length;
      return { figure: pct(lowest.percent!), text: `${lowest.code} is your lowest${below ? ` · ${plural(below, "subject")} below ${target}%` : ` · every subject at ${target}% or above`}`, tone: lowest.percent! < target ? "risk" : lowest.percent! < target + 5 ? "warn" : "good", action: { label: "Open attendance", href: "/portal/student/attendance" } };
    }
    case "recovery": {
      // The snapshot's recovery count is worked out for the standard 75 % target only.
      if (!lowest || slots.targetBasisPoints !== 7500 || slots.skipTomorrow) return null;
      if (lowest.percent! >= target) return { figure: pct(lowest.percent!), text: `No subject is below ${target}%. ${lowest.code} is the lowest.`, tone: "good", action: { label: "Open attendance", href: "/portal/student/attendance" } };
      const reachable = lowest.feasible === "feasible" && lowest.needed !== null;
      return {
        figure: reachable ? String(lowest.needed) : pct(lowest.percent!),
        text: reachable ? `${lowest.code} · ${pct(lowest.percent!)} · attend the next ${plural(lowest.needed!, "class", "classes")} to reach ${target}%` : `${lowest.code} · ${pct(lowest.percent!)} · ${target}% can’t be reached with the classes left this term`,
        tone: "risk", action: { label: "Open recovery math", href: "/portal/student/attendance" },
      };
    }
    case "today_classes": {
      const tomorrow = slots.horizon === "tomorrow";
      const n = tomorrow ? s.tomorrow.reduce((t, c) => t + c.count, 0) : s.classesToday;
      const atRisk = tomorrow ? s.tomorrow.filter((c) => c.percent !== null && c.percent < target).map((c) => c.code) : [];
      return { figure: String(n), text: `${n === 1 ? "class" : "classes"} ${tomorrow ? "tomorrow" : "today"}${atRisk.length ? ` · don’t miss ${atRisk.join(", ")}` : ""}`, tone: atRisk.length ? "warn" : "info", action: { label: "Open timetable", href: "/portal/student/timetable" } };
    }
    case "exam_countdown": {
      const e = s.exams.find((x) => !slots.subject || x.code === slots.subject);
      if (!e) return null;
      return { figure: String(e.days), text: `${e.days === 1 ? "day" : "days"} to ${e.code} ${e.title} · ${shortDate(e.date)}`, tone: e.days <= 3 ? "risk" : e.days <= 7 ? "warn" : "info", action: { label: "Practice papers", href: `/portal/student/pyqs/${e.code.toLowerCase()}` } };
    }
    case "assignments": {
      const work = s.assignments.filter((a) => !slots.subject || a.code === slots.subject);
      if (!work.length) return { figure: "0", text: "assignments waiting for submission", tone: "good", action: { label: "Open subjects", href: "/portal/student/subjects" } };
      const overdue = work.filter((a) => a.overdue).length, first = work[0];
      return { figure: String(work.length), text: `${work.length === 1 ? "assignment" : "assignments"} to submit${overdue ? ` · ${overdue} overdue` : ""} · first: ${first.title} (${first.code}), due ${shortDate(first.due)}`, tone: overdue ? "risk" : "warn", action: { label: "Open the first one", href: assignmentHref(first.offeringId, first.id) } };
    }
    case "tasks":
      return { figure: String(s.tasks.pending), text: `${s.tasks.pending === 1 ? "task" : "tasks"} open${s.tasks.overdue ? ` · ${s.tasks.overdue} overdue` : ""}${s.tasks.dueSoon ? ` · ${s.tasks.dueSoon} due soon` : ""}`, tone: s.tasks.overdue ? "risk" : "info", action: { label: "Open planner", href: "/portal/student/planner" } };
    case "fee_summary": {
      const f = s.fees;
      return { figure: f.balancePaise ? formatCharge(f.balancePaise).replace(/\.00$/, "") : "Nil", text: f.balancePaise ? (f.overdue ? "outstanding · overdue" : f.nextDue ? `outstanding · due by ${shortDate(f.nextDue)}` : "outstanding") : "nothing outstanding this term", tone: f.overdue ? "risk" : f.balancePaise ? "warn" : "good", action: { label: "Open fees", href: "/portal/student/fees" } };
    }
    case "gpa":
      return s.results.gpa === null ? null : { figure: s.results.gpa.toFixed(2), text: `CGPA · ${s.results.credits} credits${s.results.backlogs ? ` · ${plural(s.results.backlogs, "backlog")}` : ""}`, tone: s.results.backlogs ? "warn" : "info", action: { label: "Open results", href: "/portal/student/results" } };
    case "eligibility":
      return s.placement.total ? { figure: `${s.placement.eligible}/${s.placement.total}`, text: `companies you’re eligible for${s.placement.unknown ? ` · ${s.placement.unknown} need more records` : ""}`, tone: s.placement.eligible ? "good" : "warn", action: { label: "Open placements", href: "/portal/student/placements" } } : null;
    case "timeline": {
      const items = [
        ...s.exams.map((e) => ({ date: e.date, title: `${e.code} exam`, late: false })),
        ...s.assignments.map((a) => ({ date: a.due, title: `${a.title} (${a.code})`, late: a.overdue })),
        ...(s.fees.balancePaise && s.fees.nextDue ? [{ date: s.fees.nextDue, title: "Fee balance", late: s.fees.overdue }] : []),
      ].sort((a, b) => a.date.localeCompare(b.date));
      const first = items[0];
      if (!first) return null;
      return { figure: first.late ? "Late" : first.date === s.today ? "Today" : shortDate(first.date), text: `${first.title} · then ${plural(items.length - 1, "more dated item")}`, tone: first.late ? "risk" : "info", action: { label: "Open planner", href: "/portal/student/planner" } };
    }
    default:
      return null;
  }
}
