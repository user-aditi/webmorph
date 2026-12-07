// WebMorph capability catalogue. Pure data, safe on client and server.
// Intents name a student objective; each owns an ordered workflow of registered steps.
// The model (or rules) only ever selects from these IDs — it never supplies components, code or URLs.

export const stepIds = [
  "standing", "recovery", "next_classes", "today_classes",
  "exam_countdown", "study_material", "assignments", "tasks",
  "gpa", "semester_results", "eligibility", "skill_gap", "career",
  "fee_summary", "fee_ledger", "timeline", "notices", "subject_overview", "answer", "request_status",
  "resume", "applications",
] as const;
export type StepId = typeof stepIds[number];

export const intentIds = [
  "attendance_recovery", "exam_prep", "performance", "placement", "fees",
  "week_plan", "today", "coursework", "campus", "subject_focus", "question", "request_status",
] as const;
export type IntentId = typeof intentIds[number];

export type StepMeta = {
  label: string;          // component name
  source: string;         // the manual page that owns this data
  sourceLabel: string;
  wide: boolean;          // prefers full row on desktop
  mobileCost: number;     // 0..1 penalty when rendered on a small screen
  editable?: boolean;     // contains manual controls (never driven by AI)
  task?: string;          // title when a single-action request ("upload my resume") shows this step alone
};

export const steps: Record<StepId, StepMeta> = {
  standing:         { label: "Attendance standing", source: "/portal/student/attendance", sourceLabel: "Attendance", wide: true, mobileCost: 0 },
  recovery:         { label: "Recovery planner", source: "/portal/student/attendance", sourceLabel: "Attendance", wide: true, mobileCost: 0.1, editable: true },
  next_classes:     { label: "Classes ahead", source: "/portal/student/timetable", sourceLabel: "Timetable", wide: false, mobileCost: 0, task: "Your next classes" },
  today_classes:    { label: "Today’s classes", source: "/portal/student/timetable", sourceLabel: "Timetable", wide: false, mobileCost: 0 },
  exam_countdown:   { label: "Exam countdown", source: "/portal/student/exams", sourceLabel: "Exams", wide: true, mobileCost: 0, task: "Your next exams" },
  study_material:   { label: "Syllabus & practice papers", source: "/portal/student/subjects", sourceLabel: "Subjects", wide: false, mobileCost: 0.1 },
  assignments:      { label: "Coursework due", source: "/portal/student/subjects", sourceLabel: "Subjects", wide: false, mobileCost: 0, task: "Coursework to submit" },
  tasks:            { label: "Your task list", source: "/portal/student/planner", sourceLabel: "Planner", wide: false, mobileCost: 0, editable: true, task: "Your tasks" },
  gpa:              { label: "GPA overview", source: "/portal/student/results", sourceLabel: "Results", wide: true, mobileCost: 0, task: "Your CGPA" },
  semester_results: { label: "Subject results", source: "/portal/student/results", sourceLabel: "Results", wide: true, mobileCost: 0.4 },
  eligibility:      { label: "Company criteria", source: "/portal/student/placements", sourceLabel: "Placements", wide: true, mobileCost: 0.3 },
  skill_gap:        { label: "Skill gaps", source: "/portal/student/placements", sourceLabel: "Placements", wide: false, mobileCost: 0 },
  career:           { label: "Resume & applications", source: "/portal/student/placements", sourceLabel: "Placements", wide: true, mobileCost: 0.2, editable: true },
  fee_summary:      { label: "What you owe", source: "/portal/student/fees", sourceLabel: "Fees", wide: true, mobileCost: 0 },
  fee_ledger:       { label: "Fee ledger", source: "/portal/student/fees", sourceLabel: "Fees", wide: true, mobileCost: 0.5 },
  timeline:         { label: "Deadline timeline", source: "/portal/student/planner", sourceLabel: "Planner", wide: false, mobileCost: 0 },
  notices:          { label: "Notices", source: "/notices", sourceLabel: "Notices", wide: false, mobileCost: 0 },
  subject_overview: { label: "Subject at a glance", source: "/portal/student/subjects", sourceLabel: "Subjects", wide: true, mobileCost: 0 },
  answer:           { label: "Answer", source: "/policies", sourceLabel: "Policies", wide: true, mobileCost: 0 },
  request_status:   { label: "Your requests", source: "/portal/student/requests", sourceLabel: "Service requests", wide: true, mobileCost: 0, editable: true },
  resume:           { label: "Resume & skills", source: "/portal/student/placements", sourceLabel: "Placements", wide: true, mobileCost: 0, editable: true, task: "Update your resume" },
  applications:     { label: "Your applications", source: "/portal/student/placements", sourceLabel: "Placements", wide: true, mobileCost: 0, editable: true, task: "Your applications" },
};

/** fit: how directly the step serves the objective (default 1). after: steps it must follow when both are shown. */
export type WorkflowStage = { step: StepId; stage: string; why: string; fit?: number; after?: StepId[] };
export type IntentMeta = {
  label: string; verb: string; summary: string;
  workflow: WorkflowStage[];
  examples: string[];
};

// Workflows: the sequence a student would naturally follow to finish the objective, mirroring
// "Failed transactions → Root cause → Related events → Resolution". The listed order is the starting point;
// live urgency and the student's preferences re-order it, within the `after` dependencies.
export const intents: Record<IntentId, IntentMeta> = {
  attendance_recovery: {
    label: "Attendance recovery", verb: "Recover attendance", summary: "Find the subjects at risk, work out the exact classes you need and commit to them.",
    workflow: [
      { step: "standing", stage: "Where you stand", why: "Recorded attendance against your target for every enrolled subject." },
      { step: "recovery", stage: "Recovery math", why: "Exact consecutive classes needed — and what skipping would cost.", after: ["standing"] },
      { step: "next_classes", stage: "Classes to attend", why: "The scheduled sessions that decide whether you recover.", fit: 0.9 },
      { step: "tasks", stage: "Commit", why: "Turn the plan into tasks you will actually see.", fit: 0.6, after: ["recovery"] },
    ],
    examples: ["Can I skip tomorrow’s classes?", "Fix my attendance to 80%", "Which subjects are below 75%?"],
  },
  exam_prep: {
    label: "Exam preparation", verb: "Prepare for exams", summary: "Countdown, syllabus and papers, unfinished coursework, then a study plan.",
    workflow: [
      { step: "exam_countdown", stage: "What’s coming", why: "Your enrolled exams ordered by how soon they start." },
      { step: "study_material", stage: "What to study", why: "Syllabus units, books and practice papers for those subjects.", fit: 0.9 },
      { step: "assignments", stage: "Clear coursework", why: "Unsubmitted work competes with revision time.", fit: 0.8 },
      { step: "tasks", stage: "Study plan", why: "Your personal tasks, ready to add revision blocks.", fit: 0.6, after: ["exam_countdown"] },
    ],
    examples: ["Prepare me for my DSA exam", "Exams this week", "What should I study for CS2102?"],
  },
  performance: {
    label: "Academic performance", verb: "Understand my grades", summary: "Credit-weighted GPA, subject results and what they unlock.",
    workflow: [
      { step: "gpa", stage: "Your GPA", why: "Exact credit-weighted CGPA from released results only." },
      { step: "semester_results", stage: "By subject", why: "Grades, credits and attempts behind the number.", fit: 0.9 },
      { step: "eligibility", stage: "What it unlocks", why: "Company criteria evaluated against these results.", fit: 0.7, after: ["gpa"] },
    ],
    examples: ["What is my CGPA?", "Show my semester results", "How am I doing academically?"],
  },
  placement: {
    label: "Placement readiness", verb: "Get placement-ready", summary: "Where you qualify, the skills you are missing, and your applications.",
    workflow: [
      { step: "eligibility", stage: "Where you qualify", why: "Programme, GPA and backlog checks per company." },
      { step: "skill_gap", stage: "Close the gaps", why: "Skills companies ask for that your profile lacks.", fit: 0.9, after: ["eligibility"] },
      { step: "career", stage: "Resume & applications", why: "Keep your resume, skills and application tracker current.", fit: 0.9 },
      { step: "tasks", stage: "Prep plan", why: "Schedule the preparation work.", fit: 0.6, after: ["skill_gap"] },
    ],
    examples: ["Am I eligible for placements?", "Which companies can I apply to?", "Track my applications"],
  },
  fees: {
    label: "Fees", verb: "Clear my dues", summary: "Outstanding balance, the ledger behind it and the next due date.",
    workflow: [
      { step: "fee_summary", stage: "What you owe", why: "Current-semester balance and the earliest due date." },
      { step: "fee_ledger", stage: "Line by line", why: "Each fee head with paid and outstanding amounts.", fit: 0.9, after: ["fee_summary"] },
    ],
    examples: ["How much fee is pending?", "Show my fee ledger", "When is my fee due?"],
  },
  week_plan: {
    label: "Week plan", verb: "Plan my week", summary: "Every dated deadline, the classes around them and your task list.",
    workflow: [
      { step: "timeline", stage: "Deadlines", why: "Exams, coursework, tasks and fees on one timeline." },
      { step: "next_classes", stage: "Classes", why: "Your scheduled sessions in the same window.", fit: 0.9 },
      { step: "assignments", stage: "Coursework", why: "Work you still need to submit.", fit: 0.9 },
      { step: "tasks", stage: "Plan it", why: "Add and complete your own tasks.", fit: 0.7, after: ["timeline"] },
    ],
    examples: ["Plan my week", "What is due in the next 7 days?", "What should I prioritise?"],
  },
  today: {
    label: "Today", verb: "Run my day", summary: "Today’s classes, anything due, and what changed on campus.",
    workflow: [
      { step: "today_classes", stage: "Today’s classes", why: "Where you need to be, in order." },
      { step: "timeline", stage: "Due now", why: "Anything due today or already overdue.", fit: 0.9 },
      { step: "tasks", stage: "Tasks", why: "Tick off today’s tasks.", fit: 0.7 },
      { step: "notices", stage: "Campus updates", why: "Latest published notices.", fit: 0.6 },
    ],
    examples: ["What’s on today?", "My day", "What do I have today?"],
  },
  coursework: {
    label: "Coursework", verb: "Submit coursework", summary: "Pending assignments, the material they need and a plan to finish them.",
    workflow: [
      { step: "assignments", stage: "Pending", why: "Unsubmitted and overdue assignments first." },
      { step: "study_material", stage: "Material", why: "Syllabus and books for the same subjects.", fit: 0.8, after: ["assignments"] },
      { step: "tasks", stage: "Plan", why: "Break submissions into tasks.", fit: 0.6, after: ["assignments"] },
    ],
    examples: ["Which assignments are pending?", "Submit my assignments", "Overdue coursework"],
  },
  campus: {
    label: "Campus", verb: "Catch up on campus", summary: "Notices and your classes this week.",
    workflow: [
      { step: "notices", stage: "Notices", why: "Current announcements." },
      { step: "next_classes", stage: "Your week", why: "Where and when your classes are.", fit: 0.8 },
    ],
    examples: ["Any new notices?", "What’s happening on campus?"],
  },
  subject_focus: {
    label: "Subject focus", verb: "Focus on a subject", summary: "Everything about one subject: attendance, exams, coursework and material.",
    workflow: [
      { step: "subject_overview", stage: "At a glance", why: "Faculty, credits, attendance and next exam." },
      { step: "standing", stage: "Attendance", why: "Recorded attendance for this subject.", fit: 0.9, after: ["subject_overview"] },
      { step: "exam_countdown", stage: "Exam", why: "When this subject is examined.", fit: 0.9, after: ["subject_overview"] },
      { step: "assignments", stage: "Coursework", why: "Assignments for this subject.", fit: 0.9, after: ["subject_overview"] },
      { step: "study_material", stage: "Material", why: "Syllabus, books and papers.", fit: 0.9, after: ["subject_overview"] },
    ],
    examples: ["Everything about CS2101", "Show me Computer Organization"],
  },
  question: {
    label: "Answer", verb: "Ask a question", summary: "An answer taken word for word from the university’s published policies, calendar, notices and offices.",
    workflow: [{ step: "answer", stage: "Answer", why: "Extracted from the published source, with a link to read it in full." }],
    examples: ["What is the attendance policy?", "When is the next holiday?", "What scholarships can I get?"],
  },
  request_status: {
    label: "Service requests", verb: "Track a request", summary: "Where your certificate, transcript or leave request stands, or how to apply if you haven’t.",
    workflow: [{ step: "request_status", stage: "Your request", why: "Your own requests of this kind, from the Service requests page." }],
    examples: ["Where is my bonafide certificate?", "Status of my transcript request"],
  },
};

export const horizons = ["today", "tomorrow", "week", "month", "all"] as const;
export type Horizon = typeof horizons[number];
export const horizonLabels: Record<Horizon, string> = {
  today: "Today", tomorrow: "Tomorrow", week: "Next 7 days", month: "Next 30 days", all: "All dates",
};

// Signals the request itself can carry. Everything here is typed and bounded.
export type Slots = {
  intents: IntentId[];            // ordered, primary first, max 3
  subject: string | null;         // course code resolved against enrolment server-side
  subjectQuery: string | null;    // literal subject words from the request
  targetBasisPoints: number;      // 7500 = 75%
  horizon: Horizon;
  skipTomorrow: boolean;
  density: "comfortable" | "compact";
  textScale: "normal" | "large";
  contrast: boolean;
  urgent: boolean;
  hide: StepId[];
  only: StepId[];                 // "only show …" narrowing
};

export const defaultSlots: Slots = {
  intents: [], subject: null, subjectQuery: null, targetBasisPoints: 7500, horizon: "month",
  skipTomorrow: false, density: "comfortable", textScale: "normal", contrast: false, urgent: false, hide: [], only: [],
};

export const suggestions: { q: string; intent: IntentId }[] = [
  { q: "Can I skip tomorrow’s classes?", intent: "attendance_recovery" },
  { q: "Prepare me for my next exam", intent: "exam_prep" },
  { q: "Am I eligible for placements?", intent: "placement" },
  { q: "Plan my week", intent: "week_plan" },
  { q: "How much fee is pending?", intent: "fees" },
  { q: "What is my CGPA?", intent: "performance" },
];
