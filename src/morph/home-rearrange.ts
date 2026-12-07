import type { Slots, StepId } from "./catalog";
import { compose } from "./compose";
import { detect } from "./detect";
import { boxPage } from "./navigate";

/** The top search box sends Home the cards the typed text needs, in order (or null), under this event name. */
export const HOME_PREVIEW_EVENT = "cm:home-preview";

/**
 * Home rearranging while the student types (document 32 C2, decision E-115). The request is composed by the same
 * compose() as the workspace; each composed step points at the Home cards that show the same thing, and the cards
 * are ordered by the first step that needs them. Cards no step needs are left out (Home dims them).
 */
export type HomeWidget = "attendance" | "exam" | "cgpa" | "fees" | "today" | "tasks" | "calendar" | "notices" | "requests";

const cardsFor: Record<StepId, HomeWidget[]> = {
  standing: ["attendance"], recovery: ["attendance"], next_classes: ["today", "attendance"], today_classes: ["today"],
  exam_countdown: ["exam", "calendar"], study_material: ["exam"], assignments: ["tasks", "today"], tasks: ["tasks"],
  gpa: ["cgpa"], semester_results: ["cgpa"], eligibility: ["cgpa"], skill_gap: ["cgpa"], career: ["cgpa"], resume: [], applications: [],
  fee_summary: ["fees"], fee_ledger: ["fees"], timeline: ["today", "calendar"], notices: ["notices"],
  subject_overview: ["attendance", "exam"], answer: ["notices", "calendar"], request_status: ["requests", "notices"],
};

export function homeOrder(slots: Slots): HomeWidget[] {
  const order: HomeWidget[] = [];
  for (const step of compose(slots).steps) for (const card of cardsFor[step.id]) if (!order.includes(card)) order.push(card);
  return order;
}

/** Pages a bare page name leads to that no request objective covers, and the Home cards that show the same thing. */
const pageCards: Record<string, HomeWidget[]> = {
  "/portal/student/planner": ["tasks"], "/portal/student/campus#calendar": ["calendar"], "/portal/student/requests": ["requests", "notices"],
  "/notices": ["notices"], "/portal/student/timetable": ["today", "calendar"], "/portal/student/fees": ["fees"],
  "/portal/student/attendance": ["attendance"], "/portal/student/exams": ["exam", "calendar"], "/portal/student/results": ["cgpa"],
};

/**
 * The Home cards for what is typed in the top box (W-105). A bare page name ("fees", "attendance", a typo of one) still
 * opens that page on Enter, but Home previews it too: by the objective the words also read as, else by the page.
 */
export function homeCardsFor(query: string): HomeWidget[] | null {
  if (query.trim().length < 2) return null;
  const slots = detect(query)?.slots;
  const byIntent = slots?.intents.length ? homeOrder(slots) : [];
  if (byIntent.length) return byIntent;
  const page = boxPage(query);
  return page ? pageCards[page.href] ?? null : null;
}

/** One sentence for screen readers, naming the first card. */
export const homeAnnouncement = (order: HomeWidget[], labels: Record<HomeWidget, string>) =>
  order.length ? `Home rearranged: ${labels[order[0]]} first, ${order.length} related card${order.length === 1 ? "" : "s"} highlighted.` : "Home is back to its usual order.";
