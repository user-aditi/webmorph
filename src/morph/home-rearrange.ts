import type { Slots, StepId } from "./catalog";
import { compose } from "./compose";

/** The top search box sends its live interpretation (or null) to Home under this event name. */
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
  subject_overview: ["attendance", "exam"], answer: ["notices", "calendar"], request_status: ["requests"],
};

export function homeOrder(slots: Slots): HomeWidget[] {
  const order: HomeWidget[] = [];
  for (const step of compose(slots).steps) for (const card of cardsFor[step.id]) if (!order.includes(card)) order.push(card);
  return order;
}

/** One sentence for screen readers, naming the first card. */
export const homeAnnouncement = (order: HomeWidget[], labels: Record<HomeWidget, string>) =>
  order.length ? `Home rearranged: ${labels[order[0]]} first, ${order.length} related card${order.length === 1 ? "" : "s"} highlighted.` : "Home is back to its usual order.";
