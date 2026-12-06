import type { Slots } from "../catalog";
import { enrolmentQuestion, findEnrolled, teacherQuestion, type Enrolled } from "../enrolment";
import { classDayQuestion, type DayQuestion } from "../day-question";
import { pageFor } from "../navigate";
import { resolveIntent, type Resolution } from "./resolve";
import { academicToday } from "../../services/clock";

export type Routed =
  | { kind: "navigate"; href: string; ms: number }
  | { kind: "day"; day: DayQuestion; ms: number }
  | { kind: "enrolment"; asked: string; found: Enrolled | null; ms: number }
  | { kind: "teacher"; asked: string; found: Enrolled | null; ms: number }
  | { kind: "resolved"; resolution: Resolution; ms: number };

/**
 * The order every typed request goes through: a bare page name navigates, a class question about a weekday
 * is answered from the timetable, a "who teaches" or enrolment question is
 * answered from enrolment, and anything else is interpreted (rules, then the model) into slots.
 * The workspace page and the evaluation runner both call this, so the evaluation measures the app.
 */
export async function routeRequest(input: { query: string; prior: Slots | null; userId: string; clientIp?: string | null; enrolled: Enrolled[]; today?: string; signal?: AbortSignal }): Promise<Routed> {
  const started = performance.now();
  const ms = () => Math.round(performance.now() - started);
  const page = pageFor(input.query);
  if (page) return { kind: "navigate", href: page.href, ms: ms() };
  const today = input.today ?? academicToday();
  const day = input.prior?.intents.length ? null : classDayQuestion(input.query, today);
  if (day) return { kind: "day", day, ms: ms() };
  const teacher = teacherQuestion(input.query);
  if (teacher) return { kind: "teacher", asked: teacher, found: findEnrolled(teacher, input.enrolled), ms: ms() };
  const asked = enrolmentQuestion(input.query);
  if (asked) return { kind: "enrolment", asked, found: findEnrolled(asked, input.enrolled), ms: ms() };
  const resolution = await resolveIntent(input);
  return { kind: "resolved", resolution, ms: ms() };
}
