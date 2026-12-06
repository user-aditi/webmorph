import { cache } from "react";
import { createHash } from "node:crypto";
import { getDatabase } from "../../services/database";
import { withRedis } from "../../services/redis";
import type { WorkMember } from "../../domain/portal-work-queries";
import { readStudentAttendance, readStudentEligibility, studentOfferingScope } from "../../domain/student-academics";
import { dateInZone, shiftDate } from "../../domain/calendar";
import { getCurrentTerm } from "../../domain/portal-queries";
import { feeState } from "../../contracts/student-work";
import { listTasks } from "../../domain/tasks";
import type { Signals } from "../compose";
import { academicNow, academicToday } from "../../services/clock";

// A compact, numbers-only digest of the student's current situation. It drives urgency
// scoring, the written brief and Today's suggestions. Cached for 30 seconds per student
// (bounded staleness, busted on the student's own writes).
export type Snapshot = {
  today: string;
  attendance: { offeringId: string; code: string; title: string; percent: number | null; attended: number; held: number; needed: number | null; feasible: "feasible" | "not_feasible" | "impossible" | "unknown" | null; future: number; complete: boolean }[];
  exams: { code: string; title: string; offeringId: string; date: string; days: number }[];
  assignments: { id: string; code: string; title: string; offeringId: string; due: string; overdue: boolean }[];
  tasks: { pending: number; overdue: number; dueSoon: number };
  fees: { balancePaise: number; nextDue: string | null; overdue: boolean; term: string | null };
  results: { gpa: number | null; credits: number; backlogs: number | null };
  placement: { eligible: number; total: number; unknown: number };
  classesToday: number;
  tomorrow: { code: string; percent: number | null; count: number }[];
};

const TTL_SECONDS = 30;
const key = (userId: string, today: string) => `cm:snap:${createHash("sha256").update(userId).digest("hex").slice(0, 32)}:${today}`;

export async function bustSnapshot(userId: string) {
  const today = academicToday();
  await withRedis((r) => r.del(key(userId, today)), 0);
}

export const readSnapshot = cache(async (member: WorkMember, ownerId: string): Promise<Snapshot> => {
  const today = academicToday();
  const cached = await withRedis((r) => r.get(key(ownerId, today)), null);
  if (cached) { try { return JSON.parse(cached) as Snapshot; } catch { /* rebuild */ } }
  const snapshot = await buildSnapshot(member, ownerId, today);
  await withRedis((r) => r.set(key(ownerId, today), JSON.stringify(snapshot), { EX: TTL_SECONDS }), null);
  return snapshot;
});

async function buildSnapshot(member: WorkMember, ownerId: string, today: string): Promise<Snapshot> {
  const db = getDatabase(), scope = studentOfferingScope(member);
  const weekday = new Date(today + "T12:00:00Z").getUTCDay();
  const [attendance, eligibility, exams, assignments, files, tasks, term, slots] = await Promise.all([
    readStudentAttendance(member),
    readStudentEligibility(member),
    db.studentExam.findMany({ where: { offering: scope, startsAt: { gte: academicNow() } }, include: { offering: { include: { course: true } } }, orderBy: { startsAt: "asc" }, take: 20 }),
    db.studentAssignment.findMany({ where: { offering: scope }, include: { offering: { include: { course: true } } }, orderBy: { dueOn: "asc" }, take: 100 }),
    db.studentFile.findMany({ where: { studentMembershipId: member.id, kind: "assignment" }, select: { recordKey: true } }),
    listTasks(ownerId),
    getCurrentTerm(member.institutionId),
    db.studentTimetableSlot.count({ where: { offering: scope, weekday } }),
  ]);
  const fees = await db.studentFeeLine.findMany({ where: { studentMembershipId: member.id, termId: term?.id ?? "no-current-term" }, orderBy: { dueOn: "asc" } });
  const submitted = new Set(files.map((f) => f.recordKey));
  const open = fees.map((f) => ({ ...f, ...feeState(f.amountPaise, f.paidPaise) })).filter((f) => f.balance > 0);
  const weekEnd = shiftDate(today, 6);
  const pendingTasks = tasks.filter((t) => t.status === "pending");
  const days = (d: Date) => Math.round((Date.parse(dateInZone(d.toISOString(), "Asia/Kolkata")) - Date.parse(today)) / 86400000);
  return {
    today,
    attendance: attendance.map((s) => ({
      offeringId: s.offeringId, code: s.courseCode, title: s.courseTitle, percent: s.currentPercent, attended: s.attended, held: s.held,
      needed: s.recovery?.needed ?? null, feasible: s.recovery?.feasibility ?? null, future: s.futureClasses, complete: s.complete,
    })),
    exams: exams.map((e) => ({ code: e.offering.course.code, title: e.offering.course.title, offeringId: e.offeringId, date: dateInZone(e.startsAt.toISOString(), "Asia/Kolkata"), days: days(e.startsAt) })),
    assignments: assignments.filter((a) => !submitted.has(a.id)).map((a) => ({ id: a.id, code: a.offering.course.code, title: a.title, offeringId: a.offeringId, due: a.dueOn, overdue: a.dueOn < today })),
    tasks: {
      pending: pendingTasks.length,
      overdue: pendingTasks.filter((t) => t.dueDate && t.dueDate < today).length,
      dueSoon: pendingTasks.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= weekEnd).length,
    },
    fees: { balancePaise: open.reduce((a, f) => a + f.balance, 0), nextDue: open[0]?.dueOn ?? null, overdue: open.some((f) => f.dueOn < today), term: term?.name ?? null },
    results: { gpa: eligibility.results.gpa, credits: eligibility.results.credits, backlogs: eligibility.results.backlogs },
    placement: { eligible: eligibility.companies.filter((c) => c.status === "Eligible").length, total: eligibility.companies.length, unknown: eligibility.companies.filter((c) => c.status === "Cannot determine").length },
    classesToday: slots,
    tomorrow: attendance.map((a) => ({ code: a.courseCode, percent: a.currentPercent, count: a.upcoming.filter((c) => dateInZone(c.startsAt, "Asia/Kolkata") === shiftDate(today, 1)).length })).filter((t) => t.count > 0),
  };
}

/** Urgency per step, 0..1, derived only from recorded data. */
export function signalsFrom(s: Snapshot, targetBasisPoints = 7500): Signals {
  const target = targetBasisPoints / 100;
  const below = s.attendance.filter((a) => a.percent !== null && a.percent < target);
  const nextExam = s.exams[0]?.days ?? Infinity;
  const overdueWork = s.assignments.filter((a) => a.overdue).length;
  const attendance = below.length ? Math.min(1, 0.55 + below.length * 0.2) : 0;
  const exam = nextExam <= 3 ? 1 : nextExam <= 7 ? 0.75 : nextExam <= 14 ? 0.45 : nextExam < Infinity ? 0.2 : 0;
  const coursework = overdueWork ? 0.9 : s.assignments.some((a) => a.due <= shiftDate(s.today, 3)) ? 0.65 : s.assignments.length ? 0.3 : 0;
  const fee = s.fees.overdue ? 0.9 : s.fees.balancePaise > 0 ? 0.4 : 0;
  return {
    standing: attendance, recovery: attendance * 0.9, next_classes: attendance * 0.6,
    exam_countdown: exam, study_material: exam * 0.8, assignments: coursework,
    tasks: s.tasks.overdue ? 0.8 : s.tasks.dueSoon ? 0.5 : 0.2, timeline: Math.max(exam, coursework, fee) * 0.9,
    fee_summary: fee, fee_ledger: fee * 0.6, today_classes: s.classesToday ? 0.5 : 0,
    eligibility: 0.3, skill_gap: 0.3, career: 0.25, gpa: 0.3, semester_results: 0.2, notices: 0.15, subject_overview: 0.4,
  };
}
