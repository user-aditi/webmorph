// "Do I have operating systems?" is a yes/no question about the student's own enrolment. Rules pull out
// the subject words; the server checks them against current enrolment, so no model or grade view is involved.

export type Enrolled = { code: string; title: string };

const clean = (text: string) => text.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
const tail = /\s+(?:this|the|current|in|for)?\s*(?:sem|semester|term|year)\b.*$|\s+(?:subject|course|paper|class)s?$/;
const patterns: RegExp[] = [
  // "operating systems .. do i have this subject"
  /^(.{3,50}?)\s+(?:do|am|is)\s+i\s+(?:have|taking|doing|studying|enrolled|registered)\b.*\b(?:this|that|it|the)\b/,
  /^(?:do|did)\s+i\s+(?:have|take|study|get)\s+(?:a\s+|the\s+)?(?:subject|course|paper|class)?\s*(?:called|named|on)?\s*(.{2,50})$/,
  /^am\s+i\s+(?:taking|doing|studying|enrolled\s+in|registered\s+for|registered\s+in|in)\s+(?:the\s+)?(.{2,50})$/,
  /^is\s+(.{2,50}?)\s+(?:one\s+of\s+)?(?:in\s+)?my\s+(?:subjects?|courses?)$/,
  /^(?:have|did)\s+i\s+(?:got|registered\s+for|enrolled\s+in|enroll\s+in|register\s+for)\s+(.{2,50})$/,
];
const notSubjects = /^(?:any|an?|my|to|class|classes|exams?|fees?|backlogs?|attendance|enough|time|today|tomorrow|lectures?|assignments?|homework|tasks?|holidays?|leave|it)\b/;

// "Do I have lunch break today / anything due / free time" is not about a subject.
const timeWords = /(?:^| )(?:today|tonight|tomorrow|week|weekend|month|now|due|pending|left|free|break|holiday|lunch|money|time|deadline|chance|problem|doubt|permission|to)(?: |$)/;

/** The subject words of an enrolment question, or null when the request is not one. */
export function enrolmentQuestion(query: string): string | null {
  const t = clean(query);
  for (const p of patterns) {
    const m = t.match(p);
    if (!m) continue;
    const subject = m[1].replace(tail, "").replace(/\s+(?:or not|right|now)$/, "").trim();
    if (subject.length < 2 || notSubjects.test(subject) || timeWords.test(subject)) return null;
    return subject;
  }
  return null;
}

/** The enrolled subject the words name: a course code, every word of the title, or the title's initials. */
export function findEnrolled(words: string, enrolled: Enrolled[]): Enrolled | null {
  const q = clean(words);
  const code = q.replace(/\s/g, "");
  const byCode = enrolled.find((e) => e.code.toLowerCase() === code);
  if (byCode) return byCode;
  const parts = q.split(" ").filter((w) => w.length > 2 && !["and", "the", "for", "my"].includes(w));
  const titled = enrolled.filter((e) => parts.length > 0 && parts.every((w) => clean(e.title).includes(w)));
  if (titled.length === 1) return titled[0];
  const initials = enrolled.filter((e) => e.title.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("").toLowerCase() === code);
  return initials.length === 1 ? initials[0] : null;
}

/** Title-cases the student's own words for the answer ("operating systems" → "Operating Systems"). */
export const asTitle = (words: string) => words.split(" ").map((w) => ((w.length <= 3 || !/[aeiouy]/.test(w)) && /^[a-z0-9]+$/.test(w) && !["and", "of", "the", "for", "in"].includes(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ");

// "Who teaches computer organization?" names the faculty of one of the student's own subjects.
const teacherPatterns: RegExp[] = [
  /^(?:who|which (?:teacher|professor|faculty|sir|maam|madam))\s+(?:teaches|takes|is teaching|handles|is taking)\s+(?:us\s+)?(?:my\s+|the\s+)?(.{2,50}?)(?:\s+(?:class|classes|subject|course|lectures?))?$/,
  /^who(?:s| is)\s+(?:my\s+|our\s+|the\s+)?(?:teacher|professor|faculty|instructor|lecturer|prof)\s+(?:for|of|in)\s+(?:my\s+|the\s+)?(.{2,50})$/,
];

/** The subject words of a "who teaches <subject>" question, or null when the request is not one. */
export function teacherQuestion(query: string): string | null {
  const t = clean(query);
  for (const p of teacherPatterns) {
    const m = t.match(p);
    if (!m) continue;
    const subject = m[1].replace(tail, "").trim();
    return subject.length < 2 || notSubjects.test(subject) ? null : subject;
  }
  return null;
}
