// The WebMorph engine's contract. A domain supplies a catalog (its objectives, their ordered workflows and the
// steps that can appear), a lexicon for its words, and live urgency signals from its own records. The engine
// knows nothing about students: CampusMorph is one catalog (src/morph/catalog.ts), and tests/engine-domain.test.ts
// composes a second, unrelated one with the same code.

export type EngineStep = {
  label: string;
  wide: boolean;          // prefers a full row on desktop
  mobileCost: number;     // 0..1 penalty when rendered on a small screen
  editable?: boolean;     // holds manual controls: never moved ahead by urgency
  task?: string;          // title when a single-action request shows this step alone
};
/**
 * One stage of an objective's workflow. `fit` is how directly the step serves the objective (1 = it is the answer,
 * lower = supporting or follow-through; default 1). `after` names steps that must come before this one when both
 * are shown, because this step depends on them ("recovery math" needs "where you stand"). Everything else is
 * ordered by score, so live urgency and the student's preferences can move steps.
 */
export type EngineStage<S extends string> = { step: S; stage: string; why: string; fit?: number; after?: S[] };
export type EngineIntent<S extends string> = { label: string; summary: string; workflow: EngineStage<S>[] };

export type EngineCatalog<I extends string, S extends string> = {
  intents: Record<I, EngineIntent<S>>;
  steps: Record<S, EngineStep>;
  /** Shown when a request named no objective. */
  fallbackIntent: I;
  /** Open-ended objectives (no fixed subject) where the most urgent step outside the plan may join it. */
  triage: I[];
  /** Objectives whose steps stay even when the records have nothing for them (adding things is the point). */
  keepEmpty: I[];
};

/** The typed request the engine composes: objectives in order, plus presentation. Domains may add their own fields. */
export type EngineSlots<I extends string, S extends string> = {
  intents: I[];
  hide: S[];
  only: S[];
  density: "comfortable" | "compact";
  textScale: "normal" | "large";
  urgent: boolean;
};

export type Device = "desktop" | "tablet" | "mobile";
/** order: a sequence the user set with the rank arrows for this objective (optional, newest wins). */
export type Preferences<S extends string> = { pinned: S[]; hidden: S[]; weight: Partial<Record<S, number>>; order?: S[] };
/** 0..1 urgency per step, computed by the domain from its live records. */
export type Signals<S extends string> = Partial<Record<S, number>>;

export type PlannedStep<I extends string, S extends string> = {
  id: S; stage: string; why: string; intent: I;
  score: number; factors: { relevance: number; workflow: number; urgency: number; preference: number; device: number };
  size: "hero" | "wide" | "half"; pinned: boolean;
};
export type Layout<I extends string, S extends string> = {
  title: string; summary: string; primary: I; intents: I[];
  steps: PlannedStep<I, S>[]; dropped: S[];
  empty: S[];                      // left out because the records have nothing for them
  mode: "calm" | "urgent"; density: "comfortable" | "compact"; columns: 1 | 2;
};

/** Weighted rules: each matching pattern adds its weight once. */
export type Lexicon<I extends string> = Record<I, [RegExp, number][]>;
