// A second, unrelated domain for the engine: a payments operations console. It exists only in tests, to show that
// src/morph/engine composes any catalog. Its first workflow is the challenge brief's example:
// failed transactions → root cause → related events → resolution.
import type { EngineCatalog, Lexicon } from "../../src/morph/engine/types";

export type OpsIntent = "investigate_failures" | "daily_health" | "refunds";
export type OpsStep = "failed_list" | "root_cause" | "related_events" | "resolution" | "error_rate" | "refund_queue" | "settlement" | "incident_notes";

export const operations: EngineCatalog<OpsIntent, OpsStep> = {
  intents: {
    investigate_failures: { label: "Investigate failures", summary: "What failed, why, what else it touched and how to resolve it.", workflow: [
      { step: "failed_list", stage: "Failed transactions", why: "Start from what actually failed." },
      { step: "root_cause", stage: "Root cause", why: "Group the failures by their most likely cause." },
      { step: "related_events", stage: "Related events", why: "Deploys, provider incidents and alerts around the same time." },
      { step: "resolution", stage: "Resolution", why: "Retry, refund or escalate, and record it." },
    ] },
    daily_health: { label: "Today's health", summary: "How payments are doing today.", workflow: [
      { step: "error_rate", stage: "Error rate", why: "The first sign of trouble." },
      { step: "settlement", stage: "Settlement", why: "Money expected today." },
    ] },
    refunds: { label: "Refunds", summary: "Refunds waiting and what blocks them.", workflow: [
      { step: "refund_queue", stage: "Refund queue", why: "Oldest first." },
      { step: "incident_notes", stage: "Notes", why: "Record what was done." },
    ] },
  },
  steps: {
    failed_list: { label: "Failed transactions", wide: true, mobileCost: 0.2 },
    root_cause: { label: "Root cause", wide: false, mobileCost: 0.1 },
    related_events: { label: "Related events", wide: false, mobileCost: 0.3 },
    resolution: { label: "Resolution", wide: false, mobileCost: 0.1, task: "Resolve a failure" },
    error_rate: { label: "Error rate", wide: false, mobileCost: 0.1 },
    refund_queue: { label: "Refund queue", wide: true, mobileCost: 0.2 },
    settlement: { label: "Settlement", wide: false, mobileCost: 0.1 },
    incident_notes: { label: "Incident notes", wide: false, mobileCost: 0.4, editable: true },
  },
  fallbackIntent: "daily_health",
  triage: ["daily_health"],
  keepEmpty: ["refunds"],
};

export const opsWords = {
  lexicon: {
    investigate_failures: [[/\b(fail(ed|ures?|ing)?|declined|errors?)\b/, 3], [/\b(investigate|why|root cause|debug)\b/, 2], [/\btransactions?|payments?\b/, 1]],
    daily_health: [[/\b(health|how are (we|things)|status|today)\b/, 2.5], [/\berror rate|settlement\b/, 2]],
    refunds: [[/\brefunds?\b/, 3.5], [/\b(chargebacks?|reversals?)\b/, 2]],
  } satisfies Lexicon<OpsIntent>,
  stepWords: [[/\brelated( events)?|events\b/, "related_events"], [/\bnotes\b/, "incident_notes"], [/\bsettlement\b/, "settlement"], [/\bfailed\b|\bfailures\b/, "failed_list"], [/\bresolution\b/, "resolution"]] as [RegExp, OpsStep][],
};
