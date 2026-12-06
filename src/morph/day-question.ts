// "Any classes on Monday?" asks about one day of the student's own timetable. Rules find the weekday and the
// date it means; the server answers from recorded class sessions (or the weekly timetable). No model involved.

const days = [
  ["sun", "sunday"], ["mon", "monday"], ["tue", "tues", "tuesday"], ["wed", "weds", "wednesday"],
  ["thu", "thur", "thurs", "thursday"], ["fri", "friday"], ["sat", "saturday"],
] as const;
export const weekdayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const classWords = /(?:^| )(class|classes|lecture|lectures|lab|labs|timetable|time table|schedule|college|tutorial|tutorials|periods?)(?: |$)/;
// Skipping or missing a day is an attendance question, which the attendance workflow answers.
const notThis = /(?:^| )(skip|skipping|bunk|bunking|miss|missing|attendance|exam|exams|holiday|holidays|fee|fees)(?: |$)/;

export type DayQuestion = { date: string; weekday: number; name: string };

const addDays = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** The day a class question names, as the next such date from today (today itself if it matches), or null. */
export function classDayQuestion(query: string, today: string): DayQuestion | null {
  const t = query.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!classWords.test(t) || notThis.test(t)) return null;
  const words = t.split(" ");
  const weekday = days.findIndex((names) => words.some((w) => (names as readonly string[]).includes(w)));
  if (weekday < 0) return null;
  const todayWeekday = new Date(today + "T12:00:00Z").getUTCDay();
  // "next monday" on a Monday means the one a week away; otherwise the coming one.
  const ahead = (weekday - todayWeekday + 7) % 7 || (/(?:^| )next(?: |$)/.test(t) ? 7 : 0);
  return { date: addDays(today, ahead), weekday, name: weekdayNames[weekday] };
}
