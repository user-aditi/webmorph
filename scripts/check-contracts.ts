import { defaultSlots, intentIds, intents, stepIds } from "../src/morph/catalog";
import { detect } from "../src/morph/detect";
import { compose } from "../src/morph/compose";
import manifest from "../ingestion/public-sources.json";
import { sourceManifestSchema } from "../src/contracts/source-manifest";
import fixture from "../fixtures/synthetic/catalog.json";
import { catalogSchema } from "../src/contracts/catalog";
import { loadUniversityContent } from "../src/domain/university/content";
import { loadSiteContent, siteContentContext } from "../src/domain/university/site-content";
import { loadUniversityStructure } from "../src/domain/university/structure";

catalogSchema.parse(fixture); sourceManifestSchema.parse(manifest);
for (const id of intentIds) {
  for (const w of intents[id].workflow) if (!stepIds.includes(w.step)) throw new Error(`${id} references unknown step ${w.step}`);
  for (const example of intents[id].examples) { const d = detect(example); if (!d.slots.intents.includes(id) && !d.needsModel) throw new Error(`Example "${example}" does not detect ${id}`); }
  if (!compose({ ...defaultSlots, intents: [id] }).steps.length) throw new Error(`${id} composes no steps`);
}
const university = loadUniversityStructure();
const universityContent = loadUniversityContent(university.institution);
university.problems.push(...universityContent.problems, ...loadSiteContent(siteContentContext(university.institution, university, universityContent)).problems);
if (university.problems.length) throw new Error(`University structure has ${university.problems.length} problems; run npm run university:check`);
console.log(`Morph intents, workflow step references, example detection, composition, synthetic dataset and university structure (${university.courses.length} courses) valid.`);
