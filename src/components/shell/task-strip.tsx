"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Icon } from "../ui/icon";
import { clearTaskAction } from "../../app/portal/student/morph/actions";
import { readTaskView, revealStep, subscribeTask, taskStepHref, writeTask, type ActiveTask } from "./active-task";

/**
 * The task in the header. In the task's own view it names the step you are on, with Back and Next; on any other
 * page it becomes "Back to task", which returns to the same step. The cross ends the task.
 */
export function TaskStrip({ task }: { task: ActiveTask | null }) {
  const view = useSyncExternalStore(subscribeTask, readTaskView, () => "");
  if (!task) return null;
  const n = task.steps.length, at = Math.min(task.at, n - 1), step = task.steps[at];
  // Until the workspace has marked its view (the first paint after loading), the address says where we are.
  const inTask = view ? view === task.href : location.pathname + location.search === task.href;
  const end = <button type="button" className="task-end" aria-label={`End task: ${task.title}`} onClick={() => { writeTask(null); clearTaskAction().catch(() => undefined); }}><Icon name="close" width={14} height={14}/></button>;
  if (inTask) return <div className="task-strip" role="navigation" aria-label="Current task">
    <span className="task-title"><Icon name="layers" width={14} height={14}/>{task.title}</span>
    <span className="task-step">Step {at + 1} of {n} · <b>{step.stage}</b></span>
    <span className="task-moves">
      {at > 0 ? <a className="task-move" href={"#step-" + task.steps[at - 1].id} onClick={() => revealStep(task.steps[at - 1].id)}>Back</a> : <span className="task-move" aria-disabled="true">Back</span>}
      {at < n - 1 ? <a className="task-move is-next" href={"#step-" + task.steps[at + 1].id} onClick={() => revealStep(task.steps[at + 1].id)}>Next: {task.steps[at + 1].stage}</a> : <span className="task-move" aria-disabled="true">Last step</span>}
    </span>
    {end}
  </div>;
  return <div className="task-strip is-away" role="navigation" aria-label="Current task">
    <Link className="task-back" href={taskStepHref(task, at)}><Icon name="undo" width={14} height={14}/><span>Back to task</span></Link>
    <span className="task-title">{task.title}</span>
    <span className="task-step">Step {at + 1} of {n} · <b>{step.stage}</b></span>
    {end}
  </div>;
}

/** The nav links that serve the active task (its steps' source pages). */
export const taskSources = (task: ActiveTask | null) => new Set(task?.steps.map((s) => s.source) ?? []);
