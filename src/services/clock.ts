/**
 * The portal's academic date. Normally the real date in India. When DEMO_DATE (YYYY-MM-DD) is set, the calendar
 * date is that day while the time of day stays real, so an example term never goes stale: attendance, exams,
 * fees, deadlines and "today" are read as of the demo date. Sessions, rate limits, caches and "2 hours ago"
 * keep using the real clock.
 */
const DAY = 86_400_000, IST = 19_800_000;
const istDate = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);

export function demoDate(): string | null {
  const v = process.env.DEMO_DATE?.trim();
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) ? v : null;
}

/** Now, moved by whole days onto the demo date when one is set. */
export function academicNow(real = new Date()): Date {
  const demo = demoDate();
  if (!demo) return real;
  const days = Math.round((Date.parse(demo + "T00:00:00Z") - Date.parse(istDate(real) + "T00:00:00Z")) / DAY);
  return new Date(real.getTime() + days * DAY);
}

/** Today's academic date in India, YYYY-MM-DD. */
export const academicToday = (real = new Date()) => istDate(academicNow(real));
