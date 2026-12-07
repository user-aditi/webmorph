"use client";
import Link from "next/link";
import { stepUsedAction } from "../../app/portal/student/morph/actions";
import type { IntentId, StepId } from "../../morph/catalog";

/**
 * "Open <page>" under a composed step. Following it records that the student used this step, which nudges it a
 * little higher in later views of the same objective (the nudge fades by half every 14 days). Navigation never
 * waits for the record.
 */
export function SourceLink({ intent, step, href, children }: { intent: IntentId; step: StepId; href: string; children: React.ReactNode }) {
  return <Link className="text-link" href={href} onClick={() => { void stepUsedAction({ intent, step }).catch(() => undefined); }}>{children}</Link>;
}
