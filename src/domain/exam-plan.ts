// The semester assessment plan: every enrolled subject has the same four components.
// Scheduled records fill the plan; a component with no record yet is "to be announced".
export type ExamComponent = { key: "assessment-1" | "mid-semester" | "assessment-2" | "end-semester"; label: string; short: string; weight: string };
export const examComponents: ExamComponent[] = [
  { key: "assessment-1", label: "Internal assessment 1", short: "IA 1", weight: "10 marks" },
  { key: "mid-semester", label: "Mid-semester examination", short: "Mid-sem", weight: "15 marks" },
  { key: "assessment-2", label: "Internal assessment 2", short: "IA 2", weight: "15 marks" },
  { key: "end-semester", label: "End-semester examination", short: "End-sem", weight: "60 marks" },
];
export type ExamState = "completed" | "today" | "approaching" | "scheduled" | "tba";
export const stateLabel: Record<ExamState, string> = { completed: "Completed", today: "Today", approaching: "Approaching", scheduled: "Scheduled", tba: "To be announced" };

type ExamRecord = { id: string; title: string; startsAt: Date; durationMinute: number; room: string };
const componentOf = (title: string): ExamComponent["key"] | null => {
  const t = title.toLowerCase();
  if (/mid/.test(t)) return "mid-semester";
  if (/end|final/.test(t)) return "end-semester";
  if (/assessment\s*2|ia\s*2|internal 2/.test(t)) return "assessment-2";
  if (/assessment\s*1|ia\s*1|internal 1|assessment/.test(t)) return "assessment-1";
  return null;
};

export function examState(startsAt: Date | null, now: Date, approachDays = 14): ExamState {
  if (!startsAt) return "tba";
  const ms = startsAt.getTime() - now.getTime(), day = 86400000;
  const sameDay = startsAt.toDateString() === now.toDateString();
  if (sameDay) return "today";
  if (ms < 0) return "completed";
  return ms <= approachDays * day ? "approaching" : "scheduled";
}

export function semesterPlan<T extends ExamRecord>(records: T[], now: Date) {
  return examComponents.map((component) => {
    const record = records.find((r) => componentOf(r.title) === component.key) ?? null;
    return { component, record, state: examState(record?.startsAt ?? null, now) };
  });
}

/**
 * Authored demonstration only: splits a released total (out of 100) across the regulation components
 * (IA 1 10, Mid-sem 15, IA 2 15, End-sem 60) so the parts add up exactly to the recorded total.
 * Used to seed mark sheets for earlier semesters that only stored a total; never applied to real records.
 */
export function splitReleasedTotal(total: number): { assessment: string; obtained: number; maximum: number }[] | null {
  if (!Number.isInteger(total) || total < 0 || total > 100) return null;
  const max = [10, 15, 15, 60];
  const parts = max.map((m) => Math.floor((m * total) / 100));
  let rest = total - parts.reduce((a, b) => a + b, 0);
  for (let i = parts.length - 1; rest > 0; i = (i + parts.length - 1) % parts.length) { if (parts[i] < max[i]) { parts[i]++; rest--; } }
  return examComponents.map((c, i) => ({ assessment: c.label, obtained: parts[i], maximum: max[i] }));
}
