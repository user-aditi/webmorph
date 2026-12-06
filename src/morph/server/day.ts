import { getDatabase } from "../../services/database";
import { publicEventWhere } from "../../domain/university/public-queries";

export type DayClass = { offeringId: string; code: string; title: string; start: number; minutes: number; room: string; status: string };
export type DayAnswer = { classes: DayClass[]; fromTimetable: boolean; holiday: string | null };

const IST_OFFSET = 330; // minutes
const minuteOfDay = (d: Date) => (d.getUTCHours() * 60 + d.getUTCMinutes() + IST_OFFSET) % 1440;

/**
 * One day of the student's classes, from recorded class sessions (cancelled ones included, so the answer can
 * say so), or from the weekly timetable when no session is recorded for that date yet. A public holiday on the
 * academic calendar is reported alongside. Only the student's own enrolled offerings are read.
 */
export async function readDayClasses(offeringIds: string[], date: string, weekday: number): Promise<DayAnswer> {
  const db = getDatabase();
  const from = new Date(`${date}T00:00:00+05:30`), to = new Date(from.getTime() + 86400000);
  const day = new Date(`${date}T00:00:00Z`);
  const [sessions, holiday] = await Promise.all([
    db.studentClassSession.findMany({ where: { offeringId: { in: offeringIds }, startsAt: { gte: from, lt: to } }, include: { offering: { include: { course: true } } }, orderBy: { startsAt: "asc" } }),
    db.calendarEvent.findFirst({ where: { AND: [publicEventWhere, { category: "holiday", startsOn: { lte: day }, endsOn: { gte: day } }] }, select: { title: true } }),
  ]);
  if (sessions.length) return {
    classes: sessions.map((s) => ({ offeringId: s.offeringId, code: s.offering.course.code, title: s.offering.course.title, start: minuteOfDay(s.startsAt), minutes: s.durationMinute, room: s.room, status: s.status })),
    fromTimetable: false, holiday: holiday?.title ?? null,
  };
  const slots = holiday ? [] : await db.studentTimetableSlot.findMany({ where: { offeringId: { in: offeringIds }, weekday }, include: { offering: { include: { course: true } } }, orderBy: { startMinute: "asc" } });
  return {
    classes: slots.map((s) => ({ offeringId: s.offeringId, code: s.offering.course.code, title: s.offering.course.title, start: s.startMinute, minutes: s.durationMinute, room: s.room, status: "scheduled" })),
    fromTimetable: slots.length > 0, holiday: holiday?.title ?? null,
  };
}
