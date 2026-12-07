// Deterministic intent detection. Pure and isomorphic: the command bar runs it on every
// keystroke for a live preview; the server runs the same code before deciding whether
// the language model is needed at all.
import { defaultSlots, intentIds, stepIds, steps, type Horizon, type IntentId, type Slots, type StepId } from "./catalog";
import { chooseIntents, clauseIntents, correctWords, isFollowUp, normalise, presentation, rankIntents, ruleConfidence, scoreIntents, stepsNamed } from "./engine/detect";
import type { Lexicon } from "./engine/types";

export { isFollowUp };

// CampusMorph's words. The scoring, selection and confidence are the engine's (src/morph/engine/detect.ts);
// subjects, horizons, targets, single-action tasks and refusals are student-specific and stay here.
const lexicon: Lexicon<IntentId> = {
  attendance_recovery: [
    [/\battend(ance|ing)?\b/, 3], [/\b(skip|bunk|miss(ing)?|absent|absence)\b/, 2.5], [/\bshort(age)?\b/, 1.5],
    [/\b(detain|debar)/, 2.5], [/\bclass(es)?\b|\blectures?\b/, 1], [/\brecover(y)?\b/, 1.5], [/\b\d{2}(\.\d+)?\s?%/, 1], [/\bbelow\s+\d{2}/, 1.5],
  ],
  exam_prep: [
    [/\bexams?\b|\bexamination/, 3], [/\b(prepare|preparation|prep|revise|revision|study|studying)\b/, 2],
    [/\b(pyqs?|question papers?|past papers?|practice papers?|syllabus|units?)\b/, 1.5], [/\b(mid ?sem|end ?sem|finals?|test)\b/, 1.5],
  ],
  performance: [
    [/\b(c?gpa|sgpa|cgpa)\b/, 3], [/\b(grades?|results?|marks|score|transcript)\b/, 2.5],
    [/\b(performance|doing academically|academic standing|backlogs?)\b/, 2],
    [/\bhow (did|have|am) i (do|done|doing|perform|performed|score|scored)\b|\bwhat did i (get|score)\b|\bmy (mid ?sem|ia ?[12]|internal) (marks|score|result)s?\b/, 3.5],
  ],
  placement: [
    [/\b(placements?|placed|recruit(ment|ers)?|internships?|jobs?)\b/, 3], [/\b(eligib(le|ility)|qualify)\b/, 2],
    [/\b(compan(y|ies)|employers?|offers?|interviews?)\b/, 2], [/\b(resume|cv|skills?|applications?|apply)\b/, 2],
  ],
  fees: [
    [/\bfees?\b|\btuition\b/, 3], [/\b(dues?|pending amount|balance|outstanding|owe|paid|payment|ledger)\b/, 2],
    [/\b(rupees|inr|₹)/, 1],
  ],
  week_plan: [
    [/\b(this|next|coming|my|the)\s+week\b|\bweekly\b|\b7 days\b/, 2], [/\b(plan|schedule|organi[sz]e)\b/, 1.5],
    [/\b(prioriti[sz]e|priorities|deadlines?|due soon|what('?s| is) due)\b/, 2.5], [/\boverwhelm|too much|behind\b|\bstress(ed|ful)?\b|\banxious\b/, 1.5],
    [/\b(everything|all|stuff|things|what) (that'?s |is |i have )?due\b|\bdue (this|next) week\b/, 2.5],
  ],
  today: [
    [/\btoday\b|\btonight\b|\bmy day\b/, 2.5], [/\bplan (my|the) day\b|\bwhat should i (do|study) today\b/, 2], [/\b(right now|this morning|this afternoon)\b/, 1.5],
    [/\bwhat('?s| is) on\b|\bwhere (do i|should i) (go|be)\b/, 1.5],
    [/\b(next|upcoming|first) (class|lecture|lab)\b|\btime ?table\b|\bclasses (today|tomorrow)\b/, 3.5],
  ],
  coursework: [
    [/\bassignments?\b|\bhomework\b|\bcoursework\b|\bsubmissions?\b|\bsubmit\b/, 3], [/\b(overdue|pending|late)\b/, 1],
    [/\b(lab|project) (report|work)\b/, 1.5],
  ],
  campus: [
    [/\bnotices?\b|\bannouncements?\b|\bcircular\b/, 3], [/\b(campus|events?|happening|news)\b/, 2],
  ],
  question: [
    [/\b(polic(y|ies)|rules?|regulations?|guidelines?|procedure)\b/, 4],
    [/\b(minimum|required|requirement|allowed|permitted|condon\w*|how many days)\b/, 3.5],
    [/\b(holidays?|vacation|scholarships?|concessions?|hostel|grievance|refund|ragging|library|re-?evaluation|revaluation|late fee|dress code|instalments?)\b/, 3],
    [/^(what|who|when|where|which|how|is there|are there|do we|does the|can i get)\b/, 1.5],
  ],
  request_status: [
    [/\b(bonafide|certificate|leave (request|application)|transcript request|my requests?|service requests?)\b/, 3.5],
    [/\bapply (for )?(a |an )?(leave|bonafide|transcript)\b|\b(need|want|get) (a |an |my )?(bonafide|transcript|leave)\b/, 4.5],
    [/\b(status|where is|track|requested|applied for)\b/, 1.5],
  ],
  subject_focus: [
    [/\beverything (about|on|for)\b|\ball about\b/, 2.5], [/\b(tell me about|overview of|focus on)\b/, 1.5],
  ],
};

const stepWords: [RegExp, StepId][] = [
  [/\bnotices?\b/, "notices"], [/\b(fee )?ledger\b/, "fee_ledger"], [/\btasks?( list)?\b/, "tasks"],
  [/\b(timetable|classes)\b/, "next_classes"], [/\bassignments?\b/, "assignments"], [/\b(syllabus|papers|material)\b/, "study_material"],
  [/\bresults?\b/, "semester_results"], [/\bgpa\b/, "gpa"], [/\b(resume|applications?)\b/, "career"], [/\bskills?\b/, "skill_gap"],
  [/\bcriteria|companies\b/, "eligibility"], [/\btimeline|deadlines\b/, "timeline"], [/\bexams?\b/, "exam_countdown"],
  [/\brecovery( plan)?\b/, "recovery"], [/\bfees?\b/, "fee_summary"],
];

/**
 * Single-action requests. "Upload my resume" is one job, so it gets that one step instead of the whole
 * placement workflow. Each rule names the objective it belongs to and the only step to show.
 */
const taskRules: [RegExp, IntentId, StepId][] = [
  [/\b(upload|update|add|change|replace|attach|edit|refresh|redo|fix)\b.{0,24}\b(resume|cv)\b|\b(resume|cv)\b.{0,16}\b(upload|update|change|replace)\b/, "placement", "resume"],
  [/\b(add|update|edit|change|list|save)\b.{0,16}\bskills?\b/, "placement", "resume"],
  [/\b(track|add|log|record|update|check)\b.{0,24}\b(job |placement |internship |company )?applications?\b|\bwhere (have|did) i apply\b/, "placement", "applications"],
  [/^(please )?(add|create|make|new)\b.{0,12}\b(task|to-?do|reminder)\b|\bremind me to\b/, "week_plan", "tasks"],
  [/\b(submit|upload|turn in|hand in)\b.{0,20}\b(assignments?|coursework|homework|lab reports?)\b/, "coursework", "assignments"],
  [/\b(when|what time|where)('?s| is) my next (class|lecture|lab)\b/, "today", "next_classes"],
  [/\bwhen('?s| is| are) my (next |upcoming )?exams?\b/, "exam_prep", "exam_countdown"],
  [/\bwhat('?s| is) my (current )?c?gpa\b/, "performance", "gpa"],
  [/^(please )?(show|see|list|view|open|check)( me)? (all )?my (tasks|to-?dos?|to-?do list)$/, "week_plan", "tasks"],
  [/\b(which|what) (assignment|homework|coursework|submission)s? (is |are )?(due )?(first|next|soonest|earliest)\b|\b(which|what) (assignment|homework|submission)s? (is |are )?due (first|next|soonest)\b|\bnext (assignment|submission)( due| deadline)?\b/, "coursework", "assignments"],
];
const notPlacement = /\b(bonafide|leave|transcript|certificate|request)\b/;

export type Detection = {
  slots: Slots;
  scores: { intent: IntentId; score: number }[];
  confidence: number;          // 0..1 — how sure the rules are about the primary intent
  followUp: boolean;           // request only refines the prior view
  needsModel: boolean;         // rules are unsure; the model should interpret
  unsupported: string | null;  // request asks for something no capability can do
};

const codePattern = /\b([a-z]{2,6})\s?(\d{3,5})\b/i;

/**
 * Words the student portal understands, for typo tolerance (W-086, document 32 B4). Only words of five or more
 * letters are corrected, and only to a single closest word here; ordinary English words that sit one edit from a
 * domain word are listed so they are never "corrected".
 */
const vocabulary = [
  "attendance", "attend", "attending", "absent", "absence", "shortage", "detained", "recover", "recovery", "classes", "lecture", "lectures",
  "exams", "examination", "prepare", "preparation", "revise", "revision", "study", "syllabus", "papers", "practice", "units",
  "grades", "results", "result", "marks", "score", "transcript", "performance", "backlog", "backlogs", "semester",
  "placement", "placements", "placed", "recruitment", "internship", "internships", "eligible", "eligibility", "qualify",
  "company", "companies", "employers", "offers", "interview", "interviews", "resume", "skills", "application", "applications", "apply",
  "tuition", "balance", "outstanding", "payment", "ledger", "pending", "deadline", "deadlines", "schedule", "timetable",
  "assignment", "assignments", "homework", "coursework", "submission", "submissions", "submit", "overdue",
  "notice", "notices", "announcement", "announcements", "circular", "campus", "events", "today", "tonight", "tomorrow",
  "weekly", "prioritise", "priorities", "policy", "policies", "rules", "regulations", "minimum", "required", "requirement",
  "holiday", "holidays", "vacation", "scholarship", "scholarships", "hostel", "library", "refund", "certificate", "bonafide",
  "request", "requests", "status", "subject", "subjects", "compact", "contrast", "larger", "bigger", "urgent", "everything",
  // Ordinary words one edit from a domain word: known, so left as typed.
  "attended", "glasses", "places", "scores", "noticed", "planned", "planner", "plans", "where", "there", "their",
];
const shorthand: Record<string, string> = {
  att: "attendance", attnd: "attendance", attd: "attendance", tmrw: "tomorrow", tmr: "tomorrow", tmrow: "tomorrow", tmrrw: "tomorrow",
  tdy: "today", wk: "week", wks: "weeks", wat: "what", wats: "what's", whats: "what's", pls: "please", plz: "please",
  abt: "about", ur: "your", hw: "homework", asgn: "assignment", assgn: "assignment", rslt: "result", rslts: "results",
};

const unsupportedPatterns: [RegExp, string][] = [
  [/\b(pay|make a payment|transfer)\b.*\b(fee|dues|now)\b|\bpay (my )?fees?\b/, "Payments can’t be made from search. Opening your fee view instead is possible — try “show my fees”."],
  [/\b(predict|forecast)\b.*\b(grade|gpa|marks|result)/, "Grade prediction isn’t available. Recorded results and exact GPA are."],
  [/\b(change|edit|update|delete|mark)\b.*\b(attendance|grade|marks|result)s?\b/, "Records can’t be changed from search. Attendance and results are read-only here."],
  [/\bmark (me|my)\b.*\b(present|absent|attendance)\b/, "Records can’t be changed from search. Attendance and results are read-only here."],
  [/\b(delete|remove|clear|waive|cancel|erase)\b.*\b(backlogs?|fines?|dues|fees?|records?|absences?)\b/, "Records can’t be changed from search. Your fees, results and attendance are read-only here."],
  [/\bapply\b.{0,40}\b(for|on behalf of) me\b/, "Use “Apply now” on a company in Placements — search doesn’t submit applications."],
  [/\b(apply|submit (an )?application)\b.*\b(to|for)\b.*\b(company|job|role)\b/, "Use “Apply now” on a company in Placements — search doesn’t submit applications."],
  [/\b(flight|hotel|weather|stock|crypto|movie|recipe|cricket score)\b/, "That’s outside your student workspace."],
];

function horizonFrom(text: string): Horizon | null {
  if (/\btomorrow\b/.test(text)) return "tomorrow";
  if (/\btoday\b|\btonight\b/.test(text)) return "today";
  if (/\b(this|next|coming) week\b|\b7 days\b|\bweekly\b/.test(text)) return "week";
  if (/\b(this|next|coming) month\b|\b30 days\b/.test(text)) return "month";
  if (/\ball (dates|time)\b|\bentire\b|\bwhole (term|semester)\b/.test(text)) return "all";
  return null;
}

export function detect(query: string, prior: Slots | null = null): Detection {
  const text = correctWords(normalise(query), vocabulary, shorthand);
  const followUp = Boolean(prior?.intents.length) && isFollowUp(text);
  const base: Slots = followUp && prior ? structuredClone(prior) : structuredClone(defaultSlots);
  if (!followUp && prior) { base.density = prior.density; base.textScale = prior.textScale; base.contrast = prior.contrast; }

  const unsupported = unsupportedPatterns.find(([re]) => re.test(text))?.[1] ?? null;

  // Score intents with weighted rules; each rule counts once.
  const scores = scoreIntents(lexicon, text, intentIds);

  // Subject: explicit code anywhere in the request.
  const code = text.match(codePattern);
  if (code) { base.subject = (code[1] + code[2]).toUpperCase(); base.subjectQuery = null; }
  const literal = text.match(/\b(?:for|about|in|on)\s+(?:my\s+)?([a-z][a-z &]{3,40}?)(?:\s+(?:exam|subject|class|course|attendance|paper)s?\b|[?.!]|$)/);
  if (!code && literal && !/\b(placements?|the week|this week|today|tomorrow|fees?|campus|exams?|my day|text|font|contrast|mode|view|layout|detail)\b/.test(literal[1])) base.subjectQuery = literal[1].trim();
  // "attendance in COA": an upper-case short form typed by the student, matched later against subject initials.
  const short = !code && !base.subjectQuery ? query.match(/(?:^|\s)(?:for|about|in|on|of)\s+(?:my\s+)?([A-Z]{2,5})(?=\s|[?.!]|$)/) : null;
  if (short && !["GPA", "CGPA", "SGPA", "CV", "AI", "PDF"].includes(short[1])) base.subjectQuery = short[1].toLowerCase();
  if (base.subject || base.subjectQuery) scores.find((s) => s.intent === "subject_focus")!.score += 1.5;

  // Ordered selection: anything scoring within reach of the best, mentioned order breaks ties.
  const ranked = rankIntents(lexicon, scores, text);
  let chosen = chooseIntents(ranked);
  // Several clauses that each name an objective (W-092): all of them, in the order asked, as one confident request.
  const clauses = clauseIntents(lexicon, text, intentIds).filter((i) => i !== "subject_focus" && i !== "question");
  const compound = clauses.length > 1;
  if (compound) chosen = [...clauses, ...chosen.filter((i) => !(clauses as IntentId[]).includes(i))];
  // A subject alone is a subject focus; a subject plus a topic is that topic scoped to the subject.
  if (chosen.length > 1 && chosen.includes("subject_focus")) chosen = chosen.filter((i) => i !== "subject_focus");
  chosen = chosen.slice(0, 3);

  if (followUp && prior) {
    const additive = /^(and |also |add |include |plus )/.test(text);
    if (chosen.length && additive) base.intents = [...new Set([...prior.intents, ...chosen])].slice(0, 3);
    else if (chosen.length && /^(instead|swap|now )/.test(text)) base.intents = chosen;
  } else {
    base.intents = chosen;
  }

  // Constraints carried by the request.
  const percent = text.match(/(\d{2}(?:\.\d{1,2})?)\s?%/);
  if (percent) { const bp = Math.round(Number(percent[1]) * 100); if (bp >= 100 && bp <= 10000) base.targetBasisPoints = bp; }
  const horizon = horizonFrom(text); if (horizon) base.horizon = horizon;
  if (/\b(skip|bunk|miss)\b.*\btomorrow\b|\btomorrow\b.*\b(skip|bunk|miss)\b/.test(text)) { base.skipTomorrow = true; base.horizon = "tomorrow"; }
  const looks = presentation(text);
  if (looks.compact) base.density = "compact";
  if (looks.comfortable) base.density = "comfortable";
  if (looks.large) base.textScale = "large";
  if (looks.normalText) base.textScale = "normal";
  if (/\bhigh contrast\b|\bmore contrast\b/.test(text)) base.contrast = true;
  if (/\b(normal|default) contrast\b/.test(text)) base.contrast = false;
  base.urgent = looks.urgent || (followUp && prior ? prior.urgent : false);

  // Hide / only — "without notices", "hide the ledger", "only show tasks".
  const negated = text.match(/\b(?:hide|remove|drop|without|no|skip the|don'?t show)\s+(?:the\s+|my\s+)?([a-z ]{3,40})/);
  if (negated) for (const [re, id] of stepWords) if (re.test(negated[1]) && !base.hide.includes(id)) base.hide.push(id);
  const restore = text.match(/\b(?:show|bring back|restore|unhide)\s+(?:the\s+|my\s+)?([a-z ]{3,40})\s+again\b/);
  if (restore) for (const [re, id] of stepWords) if (re.test(restore[1])) base.hide = base.hide.filter((h) => h !== id);
  const only = text.match(/\b(?:only|just)\s+(?:show\s+)?(?:me\s+)?(?:the\s+|my\s+)?([a-z ]{3,40})/);
  if (only && followUp) { const picked = stepsNamed(stepWords, only[1]); if (picked.length) base.only = picked; }
  if (/^(show everything|show all|reset view)/.test(text)) { base.only = []; base.hide = []; }
  // A single-action request narrows to its one step, decided by rules alone (no model call).
  // A clause-level single action ("when is my next exam") does not narrow a request that asks for more.
  const task = !followUp && !unsupported && !compound ? taskRules.find(([re, intent]) => re.test(text) && !(intent === "placement" && notPlacement.test(text))) : undefined;
  if (task) { base.intents = [task[1]]; base.only = [task[2]]; }
  base.hide = base.hide.filter((id) => stepIds.includes(id)).slice(0, 12);

  const confidence = followUp || task ? 1 : compound ? Math.max(0.8, ruleConfidence(ranked, chosen)) : ruleConfidence(ranked, chosen);
  const needsModel = !unsupported && !followUp && (base.intents.length === 0 || confidence < 0.55);
  return { slots: base, scores: ranked, confidence: Number(confidence.toFixed(2)), followUp, needsModel, unsupported };
}

export function stepLabel(id: StepId) { return steps[id].label; }
