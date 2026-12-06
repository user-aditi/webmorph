import type { Catalog } from "../contracts/catalog";
export type CalendarTask = { id: string; title: string; dueDate: string | null; status: "pending" | "completed" };
export type CalendarEvent = { id: string; date: string; title: string; kind: "exam" | "task"; status: string; startsAt?: string };
export function dateInZone(instant: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(instant));
  return ["year","month","day"].map((part) => parts.find((entry) => entry.type === part)!.value).join("-");
}
export function shiftDate(date: string, days: number) {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0,10);
}
export function weekRange(today: string) {
  const day = new Date(today + "T12:00:00Z").getUTCDay();
  const from = shiftDate(today, -(day === 0 ? 6 : day - 1));
  return { from, to: shiftDate(from, 6) };
}
export function calendarEvents(catalog: Catalog | null, tasks: CalendarTask[]): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  if (catalog) for (const exam of catalog.exams) {
    events.push({ id: "exam:" + exam.id, date: dateInZone(exam.startsAt, catalog.context.timeZone),
      title: catalog.courses.find((course) => course.code === exam.courseCode)?.title ?? exam.courseCode,
      kind: "exam", status: exam.status, startsAt: exam.startsAt });
  }
  for (const task of tasks) if (task.dueDate) events.push({
    id: "task:" + task.id, date: task.dueDate, title: task.title, kind: "task", status: task.status,
  });
  return [...new Map(events.map((event) => [event.id,event])).values()]
    .sort((a,b) => a.date.localeCompare(b.date) || (a.startsAt ?? "").localeCompare(b.startsAt ?? "") || a.id.localeCompare(b.id));
}
export function filterEvents(events: CalendarEvent[], filters: { from: string; to: string; kind: string; completed: boolean }) {
  return events.filter((event) => (!filters.from || event.date >= filters.from) && (!filters.to || event.date <= filters.to)
    && (filters.kind === "all" || event.kind === filters.kind)
    && (filters.completed || event.kind !== "task" || event.status !== "completed"));
}
