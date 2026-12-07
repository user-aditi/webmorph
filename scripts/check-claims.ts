// Checks CLAIMS.md: every claim marked Proven or Limited has proof, and every proof line holds.
//   test <file> :: <title>       a test with this title exists in the file (CI runs the tests themselves)
//   json <file> <path> = <value> a published result has this value (path keys may contain spaces, not dots)
//   readme <text>                the README states it exactly so
//   file <path>                  the evidence file exists
//   ci <text>                    the CI workflow runs it
// Exit 1 with a list of broken proofs. Run: npm run claims:check
import { existsSync, readFileSync } from "node:fs";

const registry = readFileSync("CLAIMS.md", "utf8");
const readme = readFileSync("README.md", "utf8");
const ci = readFileSync(".github/workflows/ci.yml", "utf8");

type Claim = { id: string; title: string; status: string; proofs: string[] };
const claims: Claim[] = [];
for (const block of registry.split(/^## /m).slice(1)) {
  const heading = block.split("\n")[0];
  const match = /^(C\d+) · (.+)$/.exec(heading.trim());
  if (!match) continue;
  const status = /^\*\*(Proven|Limited|Not claimed)\.?\*\*/m.exec(block)?.[1] ?? "missing";
  const proofs = [...block.matchAll(/^- proof: `(.+)`\s*$/gm)].map((m) => m[1]);
  claims.push({ id: match[1], title: match[2], status, proofs });
}

const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : null);
const at = (value: unknown, path: string) => path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), value);
const titles = new Map<string, string>();
const testSource = (file: string) => {
  if (!titles.has(file)) titles.set(file, (read(file) ?? "").replace(/\\(["'`])/g, "$1"));
  return titles.get(file)!;
};

function verify(proof: string): string | null {
  const [kind, ...rest] = proof.split(" ");
  const arg = rest.join(" ");
  switch (kind) {
    case "test": {
      const [file, title] = arg.split(" :: ");
      if (!file || !title) return "malformed test proof";
      if (!existsSync(file)) return `missing test file ${file}`;
      const source = testSource(file);
      const named = [`"${title}"`, `'${title}'`, `\`${title}\``].some((q) => source.includes(q));
      return named ? null : `no test titled "${title}" in ${file}`;
    }
    case "json": {
      const m = /^(\S+) (.+?) = ([^=]+)$/.exec(arg); // the path may contain spaces ("steady habit")
      if (!m) return "malformed json proof";
      const text = read(m[1]);
      if (text === null) return `missing results file ${m[1]}`;
      const actual = at(JSON.parse(text), m[2]);
      return String(actual) === m[3].trim() ? null : `${m[1]} ${m[2]} is ${JSON.stringify(actual)}, not ${m[3]}`;
    }
    case "readme": return readme.includes(arg) ? null : `README does not state "${arg}"`;
    case "file": return existsSync(arg) ? null : `missing evidence file ${arg}`;
    case "ci": return ci.includes(arg) ? null : `CI does not run "${arg}"`;
    default: return `unknown proof kind "${kind}"`;
  }
}

const problems: string[] = [];
const ids = new Set<string>();
for (const c of claims) {
  if (ids.has(c.id)) problems.push(`${c.id}: duplicate id`);
  ids.add(c.id);
  if (c.status === "missing") problems.push(`${c.id}: no status (Proven, Limited or Not claimed)`);
  if ((c.status === "Proven" || c.status === "Limited") && !c.proofs.length) problems.push(`${c.id}: ${c.status} without proof`);
  for (const p of c.proofs) { const why = verify(p); if (why) problems.push(`${c.id}: ${why}`); }
}
if (!claims.length) problems.push("CLAIMS.md lists no claims");
if (!readme.includes("CLAIMS.md")) problems.push("README does not link CLAIMS.md");

const proofCount = claims.reduce((n, c) => n + c.proofs.length, 0);
if (problems.length) {
  console.error(`claims:check failed (${problems.length}):`);
  for (const p of problems) console.error(`  ✗ ${p}`);
  process.exit(1);
}
console.log(`claims:check passed: ${claims.length} claims, ${proofCount} proofs.`);
