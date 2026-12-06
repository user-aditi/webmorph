import { describe, expect, it } from "vitest";
import { answer, search, topicOf, type KnowledgeDoc } from "../src/morph/knowledge/search";

const docs: KnowledgeDoc[] = [
  { id: "p1", kind: "policy", title: "Attendance policy", heading: "Minimum attendance", paragraphs: ["Students must attend at least 75% of classes in each course to sit the end-semester examination.", "Medical leave may be condoned up to 10%."], href: "/policies/attendance#s-0", source: "Attendance policy · version 2" },
  { id: "p2", kind: "policy", title: "Scholarships and fee concessions", heading: "Merit scholarship", paragraphs: ["The top 5% of each programme receive a 25% tuition concession."], href: "/policies/scholarships#s-0", source: "Scholarships · version 1" },
  { id: "p3", kind: "policy", title: "Hostel and residence rules", heading: "Entry times", paragraphs: ["Residents must be inside the hostel by 10 pm."], href: "/policies/hostel#s-0", source: "Hostel · version 1" },
  { id: "c1", kind: "calendar", title: "Diwali break", category: "holiday", paragraphs: [], date: "2026-11-09", endDate: "2026-11-11", href: "/calendar", source: "Academic calendar" },
  { id: "c2", kind: "calendar", title: "Winter vacation", category: "holiday", paragraphs: [], date: "2026-12-19", endDate: "2027-01-03", href: "/calendar", source: "Academic calendar" },
  { id: "c3", kind: "calendar", title: "Republic Day", category: "holiday", paragraphs: [], date: "2027-01-26", endDate: "2027-01-26", href: "/calendar", source: "Academic calendar" },
];

describe("deterministic knowledge answers", () => {
  it("answers a policy question with the matching extract and its source", () => {
    const a = answer("what is the minimum attendance required?", docs, "2026-12-05");
    expect(a.found).toBe(true);
    if (a.found) { expect(a.hits[0].doc.id).toBe("p1"); expect(a.hits[0].best[0]).toMatch(/75%/); }
  });
  it("maps everyday words to policy words (scholarship → concession, hostel)", () => {
    expect(search("can I get a scholarship", docs)[0].doc.id).toBe("p2");
    expect(search("hostel timings", docs)[0].doc.id).toBe("p3");
  });
  it("gives the next upcoming holiday, skipping past ones", () => {
    const a = answer("when is the next holiday?", docs, "2026-12-05");
    expect(a.found && a.kind).toBe("calendar");
    if (a.found) { expect(a.lead).toBe("Winter vacation"); expect(a.hits.map((h) => h.doc.id)).not.toContain("c1"); }
  });
  it("says honestly when nothing matches", () => {
    const a = answer("who won the world cup", docs, "2026-12-05");
    expect(a.found).toBe(false);
    expect(a.topic).toBe("won world cup");
  });
  it("strips filler from the topic", () => { expect(topicOf("what is the policy about ragging?")).toBe("ragging"); });
});

describe("out-of-scope questions", () => {
  it("does not answer a coding request from a stray word", () => {
    const extra: KnowledgeDoc[] = [...docs, { id: "g1", kind: "policy", title: "Student grievance redressal", heading: "Raising a grievance", paragraphs: ["Talk first to the office concerned. If unresolved, write to the Registrar with the code of the issue."], href: "/policies/grievance#s-0", source: "Grievance · version 1" }];
    const r = answer("write me c++ code", extra, "2026-12-05");
    expect(r.found).toBe(false);
    expect(r.topic).toBe("c++ code");
  });
  it("leads with the section's opening rule when the heading matched", () => {
    const r = answer("minimum attendance", docs, "2026-12-05");
    expect(r.found && r.hits[0].best[0]).toMatch(/75%/);
  });
});
