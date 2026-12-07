import { listSavedViews } from "../../domain/saved-views";
import type { WorkMember } from "../../domain/portal-work-queries";
import { readStepsReached } from "./memory";

export type SavedLink = { id: string; name: string; query: string; href: string | null };

/**
 * The student's saved views, each linking to the step they last reached in it (document 32 D1). The step comes from
 * the account's memory, so a view opened on a phone continues where it was left on a laptop. Without that memory
 * (a view never worked through, or Redis unreachable) the view opens at its first step.
 */
export async function savedViewsAtStep(member: WorkMember, userId: string): Promise<SavedLink[]> {
  const views = await listSavedViews(member).catch(() => []);
  const reached = await readStepsReached(userId, views.flatMap((v) => (v.href ? [v.href] : [])));
  return views.map(({ id, name, query, href }) => ({ id, name, query, href: href && reached[href] ? `${href}#step-${reached[href]}` : href }));
}
