// Validates the hand-authored university structure without touching the database.
import { loadUniversityContent } from "../src/domain/university/content";
import { loadSiteContent, siteContentContext } from "../src/domain/university/site-content";
import { loadUniversityStructure } from "../src/domain/university/structure";

const s = loadUniversityStructure();
const content = loadUniversityContent(s.institution);
const site = loadSiteContent(siteContentContext(s.institution, s, content));
s.problems.push(...content.problems, ...site.problems);
const units = s.courses.reduce((n, c) => n + c.units.length, 0);
const topics = s.courses.reduce((n, c) => n + c.units.reduce((m, u) => m + u.topics.length, 0), 0);
console.log(`${s.institution.institution.name}: ${s.institution.schools.length} schools, ${s.institution.departments.length} departments, ${s.institution.programmes.length} programmes, ${s.institution.terms.length} terms, ${s.institution.cohorts.length} intakes, ${s.sections.length} sections, ${s.rooms.length} rooms.`);
console.log(`Content: ${content.offices.length} offices, ${content.events.length} calendar entries, ${content.notices.length} notices, ${content.policies.length} policies (${content.policies.reduce((n, p) => n + p.revisions.length, 0)} revisions).`);
console.log(`Site: ${site.pages.length} pages, ${site.people.length} people, ${site.facilities.length} facilities, ${site.admissions.length} admission schedules.`);
console.log(`Catalogue: ${s.courses.length} courses, ${units} syllabus units, ${topics} topics, ${s.curricula.length} regulations.`);
if (s.problems.length) {
  const limit = Number(process.argv[2] ?? 40);
  console.error(`${s.problems.length} problems:\n- ` + s.problems.slice(0, limit).join("\n- ") + (s.problems.length > limit ? `\n… ${s.problems.length - limit} more` : ""));
  process.exitCode = 1;
} else console.log("University structure valid.");
