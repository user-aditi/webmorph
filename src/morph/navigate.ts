// Plain navigation through the search bar. A bare page name ("subjects", "home") or an explicit
// "open / go to …" request goes straight to that page: no composition and no model call.
// Requests that ask for something ("show my fees", "how much fee is pending") still compose a view.

export type PageTarget = { href: string; label: string };

const pages: (PageTarget & { words: string[] })[] = [
  { href: "/portal/student", label: "Home", words: ["home", "dashboard", "homepage", "home page", "main page", "start"] },
  { href: "/portal/student/subjects", label: "Subjects", words: ["subjects", "subject", "courses", "my courses", "my subjects", "coursework page"] },
  { href: "/portal/student/timetable", label: "Timetable", words: ["timetable", "time table", "class schedule", "weekly timetable"] },
  { href: "/portal/student/attendance", label: "Attendance", words: ["attendance", "my attendance"] },
  { href: "/portal/student/exams", label: "Exams", words: ["exams", "exam", "exam schedule", "exam dates", "datesheet", "date sheet"] },
  { href: "/portal/student/results", label: "Results", words: ["results", "result", "grades", "marks", "marksheet", "mark sheet"] },
  { href: "/portal/student/placements", label: "Placements", words: ["placements", "placement", "jobs", "companies", "placement cell"] },
  { href: "/portal/student/fees", label: "Fees", words: ["fees", "fee", "fee ledger", "fee statement", "dues"] },
  { href: "/portal/student/requests", label: "Requests", words: ["requests", "service requests", "my requests"] },
  { href: "/notices", label: "Notices", words: ["notices", "notice board", "announcements"] },
  { href: "/portal/student/campus", label: "Campus", words: ["campus", "resources", "campus resources"] },
  { href: "/portal/student/campus#calendar", label: "Academic calendar", words: ["calendar", "academic calendar"] },
  { href: "/portal/student/planner", label: "Planner", words: ["planner", "tasks", "my tasks", "to do", "todo", "to-do list"] },
  { href: "/portal/student/profile", label: "Profile", words: ["profile", "my profile", "account"] },
  { href: "/portal/student/pyqs", label: "Practice papers", words: ["practice papers", "practice paper", "pyqs", "pyq", "previous papers", "question papers"] },
  { href: "/portal/student/morph", label: "Morph workspace", words: ["workspace", "morph", "morph workspace"] },
];

const clean = (text: string) => text.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();

/** The page a request names outright, or null when it asks for something more than a page. */
export function pageFor(query: string): PageTarget | null {
  let t = clean(query);
  t = t.replace(/^(please )?(go to|goto|open|take me to|navigate to|visit|switch to|jump to)( the| my)? /, "");
  t = t.replace(/ (page|tab|section|screen)$/, "").trim();
  const hit = pages.find((p) => p.words.includes(t));
  return hit ? { href: hit.href, label: hit.label } : null;
}

/** Pages whose name starts with what has been typed, for the search suggestions. */
export function pagesMatching(query: string, limit = 3): PageTarget[] {
  const t = clean(query).replace(/^(go to|open|take me to) /, "");
  if (t.length < 2) return [];
  return pages.filter((p) => p.label.toLowerCase().startsWith(t) || p.words.some((w) => w.startsWith(t))).slice(0, limit).map(({ href, label }) => ({ href, label }));
}
