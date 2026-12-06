import Link from "next/link";
import { Icon } from "../ui/icon";
import { morphHref } from "../../morph/slots";
import type { DayAnswer } from "../../morph/server/day";
import type { DayQuestion } from "../../morph/day-question";

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const long = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** A straight answer to "any classes on Monday?", from the student's own sessions and timetable. */
export function DayClasses({ q, day, answer, today }: { q: string; day: DayQuestion; answer: DayAnswer; today: string }) {
  const held = answer.classes.filter((c) => c.status !== "cancelled"), cancelled = answer.classes.length - held.length;
  const when = day.date === today ? `today, ${long(day.date)}` : long(day.date);
  const title = answer.holiday ? `No classes on ${when}: it’s a holiday`
    : held.length ? `Yes, ${held.length} ${held.length === 1 ? "class" : "classes"} on ${when}`
    : cancelled ? `No classes on ${when}: ${cancelled === 1 ? "the class is" : "all classes are"} cancelled`
    : `No classes on ${when}`;
  const why = answer.holiday ? `${answer.holiday}, on the academic calendar.`
    : answer.fromTimetable ? "From your weekly timetable. No class sessions are recorded for that date yet, so check notices for changes."
    : held.length || cancelled ? `From the class sessions recorded for that date${cancelled ? `; ${cancelled} cancelled` : ""}.`
    : "Nothing is scheduled for your subjects that day.";
  return <div className="morph nf enrol day-answer">
    <section className="nf-hero" aria-labelledby="day-title" data-answer={held.length ? "yes" : "no"}>
      <span className="nf-mark enrol-mark" aria-hidden="true"><Icon name="calendar" width={28} height={28}/></span>
      <div>
        <p className="morph-query"><Icon name="spark" width={16} height={16} style={{ color: "var(--signal)", flex: "none" }}/><q>{q}</q></p>
        <h1 id="day-title">{title}</h1>
        <p className="nf-why">{why}</p>
        <p className="enrol-actions">
          <Link className="secondary-button" href="/portal/student/timetable">Open timetable</Link>
          <Link className="secondary-button" href={morphHref("plan my week")}>Plan my week</Link>
        </p>
      </div>
    </section>
    {answer.classes.length > 0 && <section className="nf-section" aria-labelledby="day-list">
      <h2 id="day-list" className="nf-title">{day.name}’s classes</h2>
      <ul className="nf-pages">{answer.classes.map((c, i) => <li key={c.code + i}><Link href={`/portal/student/courses/${c.offeringId}`}>
        <span className="tag">{clock(c.start)}–{clock(c.start + c.minutes)}</span>
        <span>{c.code} · {c.title} <span className="day-room">· {c.room}</span></span>
        {c.status === "cancelled" ? <span className="tag tone-risk">Cancelled</span> : <Icon name="arrow" width={16} height={16}/>}
      </Link></li>)}</ul>
    </section>}
  </div>;
}
