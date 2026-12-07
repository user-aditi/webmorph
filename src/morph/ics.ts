import type { Snapshot } from "./server/snapshot";

/**
 * The student's own exams, unsubmitted assignment deadlines and fee due date as an iCalendar file (document 32 D3).
 * All-day events, built only from the snapshot. Text is escaped per RFC 5545 and lines are folded at 75 octets.
 */
const escape = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const day = (iso: string) => iso.replace(/-/g, "");
const next = (iso: string) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10).replace(/-/g, ""); };
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 75) {
    let cut = 75;
    while (Buffer.byteLength(rest.slice(0, cut)) > 75) cut--;
    out.push(rest.slice(0, cut)); rest = " " + rest.slice(cut);
  }
  return [...out, rest].join("\r\n");
}

export function calendarFile(s: Pick<Snapshot, "exams" | "assignments" | "fees">, stamp: Date): string {
  const now = stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const events = [
    ...s.exams.map((e) => ({ uid: `exam-${e.code}-${e.date}`, date: e.date, summary: `${e.code} exam · ${e.title}` })),
    ...s.assignments.map((a) => ({ uid: `assignment-${a.id}`, date: a.due, summary: `Due: ${a.title} (${a.code})` })),
    ...(s.fees.balancePaise && s.fees.nextDue ? [{ uid: `fees-${s.fees.nextDue}`, date: s.fees.nextDue, summary: "Fee payment due" }] : []),
  ];
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CampusMorph//Student deadlines//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:CampusMorph deadlines",
    ...events.flatMap((e) => ["BEGIN:VEVENT", `UID:${e.uid}@campusmorph`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${next(e.date)}`, `SUMMARY:${escape(e.summary)}`, "END:VEVENT"]),
    "END:VCALENDAR"];
  return lines.map(fold).join("\r\n") + "\r\n";
}
