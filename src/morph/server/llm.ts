import { z } from "zod";
import { callStudentJson } from "../../services/student-llm";
import { horizons, intentIds, intents, stepIds, steps, type Slots } from "../catalog";

// The model returns typed slots only. It never sees student records and cannot name
// components outside the registry, URLs, code, styles or write actions.
export const modelSchema = z.strictObject({
  status: z.enum(["supported", "clarify", "unsupported"]),
  message: z.string().max(240),
  intents: z.array(z.enum(intentIds)).max(3),
  subjectQuery: z.string().max(60).nullable(),
  targetBasisPoints: z.number().int().min(100).max(10000),
  horizon: z.enum(horizons),
  skipTomorrow: z.boolean(),
  density: z.enum(["comfortable", "compact"]),
  textScale: z.enum(["normal", "large"]),
  contrast: z.boolean(),
  urgent: z.boolean(),
  hide: z.array(z.enum(stepIds)).max(18),
  only: z.array(z.enum(stepIds)).max(18),
});
export type ModelSlots = z.infer<typeof modelSchema>;

const catalogue = Object.fromEntries(Object.entries(intents).map(([id, m]) => [id, { label: m.label, summary: m.summary, steps: m.workflow.map((w) => w.step), examples: m.examples }]));
const stepCatalogue = Object.fromEntries(Object.entries(steps).map(([id, m]) => [id, m.label]));

const instruction = `You are the intent interpreter of CampusMorph, a student portal whose interface restructures itself around the student's objective.
Map the request to typed interface slots. The application then composes registered components, reads the student's own records and calculates every fact. You never see or state student facts.
Return JSON only, matching the schema.
- intents: 1-3 objective IDs from the catalogue, primary first, in the user's order of emphasis. Choose the objective the student is trying to accomplish, not just keywords. Exam timetable questions are exam_prep; "should I go to class/skip" is attendance_recovery; priorities across modules is week_plan; one subject in depth with no other objective is subject_focus. Questions about rules, policies, holidays, the calendar, scholarships, hostel, offices or facilities are question; asking where a certificate, transcript or leave request stands is request_status.
- subjectQuery: a course code or the literal subject words the user typed (e.g. "data structures"), else null. Never invent a subject.
- targetBasisPoints: attendance target, 75% = 7500 (default 7500).
- horizon: today | tomorrow | week (next 7 days) | month (next 30 days, default) | all.
- skipTomorrow: true only when the user asks about skipping/missing tomorrow's classes (then horizon tomorrow and include attendance_recovery).
- density compact for "compact/less clutter/minimal"; textScale large for "bigger text/can't read"; contrast true for "high contrast"; urgent true when the user signals urgency or stress about time.
- hide: step IDs the user asked to remove; only: step IDs when the user asks to show only certain things. Otherwise []. A request for one action (upload or update a resume, add a task, submit an assignment, when is my next exam or class, what is my CGPA, track an application) sets only to that single step (resume, tasks, assignments, exam_countdown, next_classes, gpa, applications).
- Follow-ups: when a prior slot object is supplied and the request refines it ("make it compact", "also fees", "hide notices"), return the full updated slots, preserving everything not mentioned.
- status clarify when the objective is genuinely ambiguous (message: one short question). status unsupported for payments, changing records, grade prediction, external applications or anything outside a student portal (message: one short sentence). Otherwise supported with message "".
Objective catalogue: ${JSON.stringify(catalogue)}
Step IDs: ${JSON.stringify(stepCatalogue)}`;

export async function interpretWithModel(query: string, prior: Slots | null, signal?: AbortSignal) {
  return callStudentJson(modelSchema, instruction, query, prior, signal, 1200, 8000);
}
