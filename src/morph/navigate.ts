// Plain navigation through the search bar. A bare page name ("subjects", "home") or an explicit
// "open / go to …" request goes straight to that page: no composition and no model call.
// Requests that ask for something ("show my fees", "how much fee is pending") still compose a view.

export type PageTarget = { href: string; label: string };

const pages: (PageTarget & { words: string[] })[] = [
  { href: "/portal/student", label: "Home", words: ["home", "dashboard", "homepage", "home page", "main page", "start"] },
  { href: "/portal/student/subjects", label: "Subjects", words: ["subjects", "subject", "courses", "my courses", "my subjects", "coursework page"] },
  { href: "/portal/student/subjects", label: "Subjects and their faculty", words: ["faculty", "faculty list", "my faculty", "teachers", "my teachers", "professors", "lecturers", "who teaches me"] },
  { href: "/portal/student/timetable", label: "Timetable", words: ["timetable", "time table", "class schedule", "weekly timetable"] },
  { href: "/portal/student/attendance", label: "Attendance", words: ["attendance", "my attendance"] },
  { href: "/portal/student/exams", label: "Exams", words: ["exams", "exam", "exam schedule", "exam dates", "datesheet", "date sheet"] },
  { href: "/portal/student/results", label: "Results", words: ["results", "result", "grades", "marks", "marksheet", "mark sheet", "cgpa", "gpa", "sgpa"] },
  { href: "/portal/student/placements", label: "Placements", words: ["placements", "placement", "jobs", "companies", "placement cell", "internships"] },
  { href: "/portal/student/fees", label: "Fees", words: ["fees", "fee", "fee ledger", "fee statement", "dues", "payments"] },
  { href: "/portal/student/requests", label: "Requests", words: ["requests", "service requests", "my requests", "certificates"] },
  { href: "/notices", label: "Notices", words: ["notices", "notice board", "announcements"] },
  { href: "/portal/student/campus", label: "Campus", words: ["campus", "resources", "campus resources", "campus hub"] },
  { href: "/portal/student/campus#calendar", label: "Academic calendar", words: ["calendar", "academic calendar", "holidays"] },
  { href: "/portal/student/planner", label: "Planner", words: ["planner", "tasks", "my tasks", "to do", "todo", "to-do list"] },
  { href: "/portal/student/profile", label: "Profile", words: ["profile", "my profile", "account", "my account", "my details", "id card", "settings", "display settings", "accessibility"] },
  { href: "/portal/student/pyqs", label: "Practice papers", words: ["practice papers", "practice paper", "pyqs", "pyq", "previous papers", "question papers"] },
  { href: "/help", label: "Help", words: ["help centre", "help center", "support", "helpdesk", "help desk"] },
  { href: "/account-help", label: "Account help", words: ["account help", "forgot password", "reset password", "password", "login help", "sign in help", "cant log in", "cant sign in", "login problem"] },
  { href: "/contact", label: "Office contacts", words: ["contact", "contacts", "offices", "office contacts", "phone numbers", "who to contact"] },
  { href: "/library", label: "Library", words: ["library", "readings", "books"] },
  { href: "/policies", label: "Policies", words: ["policies", "policy", "rules", "regulations"] },
  { href: "/academics/courses", label: "Course catalogue", words: ["course catalogue", "catalogue", "catalog", "course catalog"] },
  { href: "/portal/student/morph/evaluation", label: "How Morph is measured", words: ["how morph is measured", "evaluation", "accuracy", "morph accuracy"] },
  { href: "/disclosures", label: "About this demo", words: ["about", "about this demo", "disclosures"] },
  { href: "/portal/student", label: "Home", words: ["workspace", "morph", "morph workspace"] },
];

/** Edit distance allowing one swap of neighbouring letters (so "prfile", "profiel" and "atendance" all count as one or two). */
export function typoDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/** Short words allow one slip, longer ones two; very short ones (under five letters) must be exact. */
const allowed = (word: string) => (word.length < 5 ? 0 : word.length < 9 ? 1 : 2);
const near = (typed: string, word: string) => typed === word || (allowed(word) > 0 && typoDistance(typed, word, allowed(word)) <= allowed(word));

const clean = (text: string) => text.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();

const strip = (text: string) => clean(text)
  .replace(/^(please )?(go to|goto|open|take me to|navigate to|visit|switch to|jump to)( the| my)? /, "")
  .replace(/ (page|tab|section|screen)$/, "").trim();

/** The page a request names outright, or null when it asks for something more than a page. A slip of the keyboard
 *  in the name ("my prfile", "atendance") still finds it; anything longer than a page name is left to compose. */
export function pageFor(query: string): PageTarget | null {
  const t = strip(query);
  const exact = pages.find((p) => p.words.includes(t));
  if (exact) return { href: exact.href, label: exact.label };
  // "my profile" style names without "my", then typos: only for page-name-sized text (at most three words).
  const bare = t.replace(/^my /, "");
  if (!bare || bare.split(" ").length > 3) return null;
  const typo = pages.find((p) => p.words.some((w) => near(bare, w) || near(bare, w.replace(/^my /, ""))));
  return typo ? { href: typo.href, label: typo.label } : null;
}

/** Pages whose name starts with what has been typed, then pages a typo is close to, for the search suggestions. */
export function pagesMatching(query: string, limit = 3): PageTarget[] {
  const t = clean(query).replace(/^(go to|open|take me to) /, "").replace(/^my /, "");
  if (t.length < 2) return [];
  const out: PageTarget[] = [];
  const add = (p: PageTarget) => { if (!out.some((o) => o.href === p.href && o.label === p.label)) out.push({ href: p.href, label: p.label }); };
  for (const p of pages) if (p.label.toLowerCase().startsWith(t) || p.words.some((w) => w.startsWith(t) || w.replace(/^my /, "").startsWith(t))) add(p);
  if (t.length >= 4 && out.length < limit) for (const p of pages) if (p.words.some((w) => near(t, w) || (t.length >= 5 && w.length > t.length && near(t, w.slice(0, t.length))))) add(p);
  return out.slice(0, limit);
}

/** Every kind of help on offer, for "help", "support", "I'm stuck" and the like: the box lists them all at once. */
export const helpTopics: (PageTarget & { note: string })[] = [
  { href: "/help", label: "Help centre", note: "Ask a question or find the right place" },
  { href: "/account-help", label: "Account help", note: "Signing in, passwords and student access" },
  { href: "/contact", label: "Office contacts", note: "Who handles fees, exams and certificates" },
  { href: "/portal/student/subjects", label: "Your faculty", note: "Each subject lists who teaches it" },
  { href: "/policies", label: "Rules and policies", note: "Attendance, exams, fees and hostel" },
  { href: "/portal/student/requests", label: "Service requests", note: "Bonafide, transcript or leave" },
  { href: "/portal/student/profile", label: "Profile and display", note: "Your details, larger text, contrast" },
];
const BARE_HELP = /^(help|help me|help page|i need help|need help|get help|support|assistance|helpdesk|help desk|stuck|im stuck|i am stuck|problem|issue|i have a problem|i have an issue|hepl|hlep|halp)$/;
export function wantsHelp(query: string): boolean {
  const t = clean(query);
  return BARE_HELP.test(t)
    || /^(help|support) (with|on|for)\b/.test(t)
    || /^who (can|do|should) i (contact|ask|talk to|speak to|reach)\b/.test(t);
}

/**
 * Where the top box's Enter goes without composing (W-102): a page name, or the help centre for a bare request for
 * help. The interpreter still treats a bare "help" as unclear (held-out case H109 expects a clarifying question);
 * the box answers that by opening the help centre, which lists every kind of help, while its popover lists them too.
 */
export function boxPage(query: string): PageTarget | null {
  return pageFor(query) ?? (BARE_HELP.test(clean(query)) ? { href: "/help", label: "Help" } : null);
}
