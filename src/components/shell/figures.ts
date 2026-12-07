import type { Snapshot } from "../../morph/server/snapshot";

/** One live figure per page in the section menus (docs/34 phase 1), from the student's own snapshot. Server only. */
export function navFigures(s: Snapshot): Record<string, string> {
  const f: Record<string, string> = {};
  const known = s.attendance.filter((a) => a.percent !== null);
  if (known.length) f["/portal/student/attendance"] = `${Math.round(Math.min(...known.map((a) => a.percent!)))}% lowest`;
  if (s.attendance.length) f["/portal/student/subjects"] = `${s.attendance.length} subjects`;
  if (s.classesToday) f["/portal/student/timetable"] = `${s.classesToday} today`;
  if (s.exams[0]) f["/portal/student/exams"] = s.exams[0].days <= 0 ? "Today" : `in ${s.exams[0].days} day${s.exams[0].days === 1 ? "" : "s"}`;
  if (s.results.gpa !== null) f["/portal/student/results"] = `CGPA ${s.results.gpa.toFixed(2)}`;
  f["/portal/student/fees"] = s.fees.balancePaise > 0 ? `₹${Math.round(s.fees.balancePaise / 100).toLocaleString("en-IN")} due` : "Paid up";
  if (s.placement.total) f["/portal/student/placements"] = `${s.placement.eligible} of ${s.placement.total} eligible`;
  if (s.tasks.pending) f["/portal/student/planner"] = `${s.tasks.pending} to do`;
  return f;
}

/** Figures that need attention are marked so the menu can colour them. */
export function navAlerts(s: Snapshot): string[] {
  const a: string[] = [];
  if (s.attendance.some((x) => x.percent !== null && x.percent < 75)) a.push("/portal/student/attendance");
  if (s.fees.overdue) a.push("/portal/student/fees");
  if (s.exams[0] && s.exams[0].days <= 7) a.push("/portal/student/exams");
  if (s.tasks.overdue) a.push("/portal/student/planner");
  return a;
}
