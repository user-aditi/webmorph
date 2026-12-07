"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "../ui/icon";
import { endTask, readTaskView, revealStep, subscribeTask, taskStepHref, type ActiveTask } from "./active-task";

/**
 * The task pill (docs/34 phase 1, W-100): the active task as one slim pill that floats, so it never moves the page.
 * - In the task's own view: the step you are on, Back and Next, and Home (no cross: leaving is not ending).
 * - On Home: "Resume where you left off", and the cross ends the task, so Home is back to normal.
 * - On any other page: Resume, which returns to the same step, and the cross.
 */
export function TaskStrip({ task }: { task: ActiveTask | null }) {
  const view = useSyncExternalStore(subscribeTask, readTaskView, () => "");
  const path = usePathname();
  if (!task) return null;
  const n = task.steps.length, at = Math.min(task.at, n - 1), step = task.steps[at];
  // Until the view has marked itself (the first paint after loading), the address says where we are.
  const inTask = view ? view === task.href : location.pathname + location.search === task.href;
  const onHome = path === "/portal/student" && !location.search;
  const end = <button type="button" className="tp-end" aria-label={`End task: ${task.title}`} onClick={() => endTask(task.href)}><Icon name="close" width={14} height={14}/></button>;
  const dots = <span className="tp-dots" aria-hidden="true">{task.steps.map((s, i) => <i key={s.id} data-done={i < at || undefined} data-on={i === at || undefined}/>)}</span>;
  if (inTask) return <div className="task-pill" role="navigation" aria-label="Current task">
    <span className="tp-title"><Icon name="layers" width={14} height={14}/>{task.title}</span>
    {dots}
    <span className="task-step">Step {at + 1} of {n} · <b>{step.stage}</b></span>
    <span className="tp-moves">
      {at > 0 ? <a className="tp-move" href={"#step-" + task.steps[at - 1].id} onClick={() => revealStep(task.steps[at - 1].id)}>Back</a> : <span className="tp-move" aria-disabled="true">Back</span>}
      {at < n - 1 ? <a className="tp-move is-next" href={"#step-" + task.steps[at + 1].id} onClick={() => revealStep(task.steps[at + 1].id)}>Next: {task.steps[at + 1].stage}</a> : <span className="tp-move" aria-disabled="true">Last step</span>}
    </span>
    <Link className="tp-home" href="/portal/student" aria-label="Back to Home"><Icon name="home" width={14} height={14}/><span>Home</span></Link>
  </div>;
  return <div className={"task-pill is-away" + (onHome ? " is-home" : "")} role="navigation" aria-label="Current task">
    <span className="tp-title"><Icon name="layers" width={14} height={14}/>{task.title}</span>
    {onHome && dots}
    <span className="task-step">Step {at + 1} of {n} · <b>{step.stage}</b></span>
    <Link className="tp-move is-next" href={taskStepHref(task, at)}>{onHome ? "Resume where you left off" : "Resume"}<Icon name="arrow" width={13} height={13}/></Link>
    {end}
  </div>;
}

/** The pages that serve the active task (its steps' source pages). */
export const taskSources = (task: ActiveTask | null) => new Set(task?.steps.map((s) => s.source) ?? []);
