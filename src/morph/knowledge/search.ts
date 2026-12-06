// Deterministic question answering over the university's public reference content.
// Pure and testable: callers supply documents; nothing here reads private records or calls a model.

export type KnowledgeDoc = {
  id: string; kind: "policy" | "calendar" | "notice" | "office" | "facility" | "page";
  title: string; heading?: string; paragraphs: string[];
  href: string; source: string;            // where the student can read the whole thing
  date?: string; endDate?: string; category?: string; // calendar entries (ISO dates)
};
export type Hit = { doc: KnowledgeDoc; score: number; best: string[]; coverage: number; unknown?: number };
export type Answer =
  | { found: true; topic: string; lead: string; hits: Hit[]; kind: "calendar" | "reference" }
  | { found: false; topic: string; nearby: Hit[] };

const stop = new Set("a an the is are was were be been am i me my mine we our you your it its of to in on for at by with from and or not no do does did can could should would will shall may might what whats which who whom whose where when why how there here this that these those any some about tell show give find know need want get got have has had please much many more most next upcoming coming university college campus happen happens happened if else also just like really there write make create generate build solve explain help let lets us".split(" "));
// Words students use → words the documents use.
const synonyms: Record<string, string[]> = {
  bunk: ["attendance", "absence"], skip: ["attendance"], absent: ["attendance", "leave"], attendance: ["attendance"],
  holiday: ["holiday", "vacation"], holidays: ["holiday", "vacation"], vacation: ["vacation", "holiday"], break: ["vacation", "holiday"], off: ["holiday"],
  bonafide: ["bonafide", "certificate"], certificate: ["certificate"], transcript: ["transcript"],
  scholarship: ["scholarship", "concession"], scholarships: ["scholarship", "concession"], concession: ["concession", "scholarship"], financial: ["concession", "scholarship"], aid: ["concession", "scholarship"],
  hostel: ["hostel", "residence"], curfew: ["entry", "inside", "hostel"], room: ["hostel", "room"], warden: ["hostel", "warden"],
  fee: ["fee", "fees"], fees: ["fee", "fees"], refund: ["refund"], late: ["late"], fine: ["late", "fee"], instalment: ["instalment"], installment: ["instalment"], emi: ["instalment"],
  exam: ["examination"], exams: ["examination"], examination: ["examination"], test: ["test", "examination"], marks: ["marks", "grade"], grade: ["grade"], grades: ["grade"], cgpa: ["grade", "cgpa"], gpa: ["grade"],
  revaluation: ["review", "answer"], reevaluation: ["review", "answer"], recheck: ["review", "answer"], failed: ["supplementary", "pass"], backlog: ["supplementary", "backlogs"], supplementary: ["supplementary"],
  phone: ["phones", "devices"], mobile: ["phones", "devices"], late_entry: ["entry"], id: ["identity"],
  complaint: ["grievance"], complain: ["grievance"], grievance: ["grievance"], ragging: ["ragging"], harassment: ["ragging", "grievance"],
  gym: ["fitness", "gym"], subject: ["course", "subject"], subjects: ["course", "subject"], fail: ["supplementary", "pass", "fail"],
  library: ["library"], book: ["borrowing", "library"], books: ["borrowing", "library"], borrow: ["borrowing"], laptop: ["laptop"],
  placement: ["placement", "recruitment"], placements: ["placement"], job: ["placement", "offer"], offer: ["offer"], internship: ["internship"],
  leave: ["leave"], medical: ["medical", "condonation"], condone: ["condonation"], condonation: ["condonation"], shortage: ["shortfall"],
  cheating: ["misconduct", "integrity"], plagiarism: ["misconduct", "integrity"], copy: ["misconduct"],
  registration: ["registration"], register: ["registration"], semester: ["semester"], start: ["begin", "classes"], starts: ["begin", "classes"], begin: ["begin"], end: ["end", "last"], ends: ["end", "last"], results: ["results"],
  office: ["office"], timing: ["hours"], timings: ["hours"], hours: ["hours"], open: ["open", "hours"], where: ["location"],
};
// "change", "changed" and "changes" all reduce to "chang".
const stem = (w: string) => w.replace(/(ies)$/, "y").replace(/(ing|ed|es|s)$/, "").replace(/e$/, "");
// Keep programming-language names ("c++", "c#") as words instead of dropping them as punctuation.
const symbols = (t: string) => t.replace(/\bc\+\+/g, " cplusplus ").replace(/\bc#/g, " csharp ").replace(/\bf#/g, " fsharp ");
export function terms(text: string) {
  return symbols(text.toLowerCase()).replace(/[’']/g, "").replace(/re-?evaluat\w*/g, "revaluation").split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !stop.has(w));
}
function expand(words: string[]) {
  const out = new Map<string, number>();
  for (const w of words) {
    out.set(stem(w), Math.max(out.get(stem(w)) ?? 0, 1));
    for (const s of synonyms[w] ?? []) out.set(stem(s), Math.max(out.get(stem(s)) ?? 0, 0.8));
  }
  return out;
}
/** The words a student asked about, for honest "nothing found about …" replies. */
export function topicOf(query: string) {
  // Shown back to the student, so keep their own spelling ("c++"), minus filler words.
  const skip = new Set(["policy", "policies", "rule", "rules", "regulation", "procedure", "information", "info", "details"]);
  const words = query.trim().split(/\s+/).filter((raw) => { const w = raw.toLowerCase().replace(/[’'?.!,]/g, ""); return w && !stop.has(w) && !skip.has(w); });
  return words.slice(0, 6).join(" ").replace(/[?.!,]+$/, "") || query.trim().slice(0, 60);
}

export function search(query: string, docs: KnowledgeDoc[], limit = 4): Hit[] {
  const words = [...new Set(terms(query))];
  const q = expand(words);
  if (!q.size) return [];
  const tokenised = docs.map((d) => ({ d, title: new Set(terms(`${d.title} ${d.heading ?? ""} ${d.category ?? ""}`).map(stem)), body: d.paragraphs.map((p) => new Set(terms(p).map(stem))) }));
  // Inverse document frequency keeps common words ("student", "course") from dominating.
  const df = new Map<string, number>();
  for (const t of tokenised) for (const w of new Set([...t.title, ...t.body.flatMap((b) => [...b])])) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = (w: string) => Math.log(1 + docs.length / (1 + (df.get(w) ?? 0)));
  const hits = tokenised.map(({ d, title, body }) => {
    let score = 0;
    for (const [w, weight] of q) {
      if (title.has(w)) score += 2.2 * weight * idf(w);
      else if (body.some((b) => b.has(w))) score += weight * idf(w);
    }
    // Strongest paragraphs inside the document become the extract.
    const ranked = d.paragraphs.map((p, i) => ({ p, s: [...q].reduce((a, [w, weight]) => a + (body[i].has(w) ? weight * idf(w) : 0), 0) })).sort((a, b) => b.s - a.s);
    // When the section heading itself matched, its opening paragraph states the rule; lead with it.
    const headed = [...q.keys()].some((w) => title.has(w));
    const picked = ranked.filter((r, i) => i === 0 || r.s >= ranked[0].s * 0.6).slice(0, 2).map((r) => r.p);
    const best = headed && d.paragraphs.length ? d.paragraphs.filter((p) => p === d.paragraphs[0] || p === picked[0]).slice(0, 2) : picked;
    // Preamble sections ("Purpose", "Scope") rarely answer a question; prefer the substantive rule.
    if (/^(purpose|scope|introduction|overview|definitions?|applicability)\b/i.test(d.heading ?? "")) score *= 0.6;
    // Coverage: share of the asked-about words (or their synonyms) this document actually mentions.
    const has = (w: string) => title.has(w) || body.some((b) => b.has(w));
    const covered = words.filter((w) => has(stem(w)) || (synonyms[w] ?? []).some((x) => has(stem(x)))).length;
    return { doc: d, score: Number(score.toFixed(3)), best, coverage: words.length ? covered / words.length : 0, unknown: 0 };
  }).filter((h) => h.score > 0).sort((a, b) => b.score - a.score);
  // Words no document mentions at all ("cplusplus", "cricket") mark the question as out of scope.
  const unknown = words.filter((w) => !df.has(stem(w)) && !(synonyms[w] ?? []).some((x) => df.has(stem(x)))).length;
  for (const h of hits) h.unknown = unknown;
  return hits.slice(0, limit);
}

const isHolidayQuestion = (q: string) => /\b(holiday|holidays|vacation|break|day off|off day)\b/.test(q);
const calendarCue = (q: string) => /\b(when|date|dates|next|upcoming|schedule|start|starts|begin|end|ends|last day|deadline|calendar)\b/.test(q);

/** Pick the answer. Calendar questions prefer the next upcoming matching entry; everything else the best reference extract. */
export function answer(query: string, docs: KnowledgeDoc[], today: string, minScore = 1.6): Answer {
  const q = query.toLowerCase(), topic = topicOf(query);
  if (isHolidayQuestion(q) || (calendarCue(q) && search(query, docs.filter((d) => d.kind === "calendar"), 1)[0]?.score >= minScore)) {
    const events = docs.filter((d) => d.kind === "calendar" && (d.endDate ?? d.date ?? "") >= today);
    const pool = isHolidayQuestion(q) ? events.filter((e) => e.category === "holiday" || /vacation|holiday/i.test(e.title)) : search(query, events, 8).map((h) => h.doc);
    const ordered = [...pool].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
    if (ordered.length) {
      const first = ordered[0];
      return { found: true, kind: "calendar", topic, lead: first.title, hits: ordered.slice(0, 4).map((doc) => ({ doc, score: 1, best: doc.paragraphs.slice(0, 1), coverage: 1, unknown: 0 })) };
    }
  }
  const hits = search(query, docs.filter((d) => d.kind !== "calendar" || (d.endDate ?? d.date ?? "") >= today));
  // A strong score from one stray word ("final" in "final-year") is not an answer: most of the question must be covered.
  const enough = hits[0] && (hits[0].unknown ? hits[0].coverage > 0.5 : hits[0].coverage >= 0.5);
  if (!hits.length || hits[0].score < minScore || !enough) return { found: false, topic, nearby: hits.filter((h) => h.score >= minScore / 2).slice(0, 3) };
  return { found: true, kind: "reference", topic, lead: hits[0].doc.title, hits };
}
