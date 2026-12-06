// Pre-demo check for a local presentation. Confirms services, example students, the AI interpreter and
// each student's demo story, then prints the scripted URLs. Prints no credentials or private records:
// only counts, course codes and percentages from authored example data.
//   npm run demo:check            read-only check
//   npm run demo:check -- --reset  also clears sign-in counters, the AI breaker and the example
//                                  students' Morph memory, so a rehearsal starts from a clean state
import fs from "node:fs";
import path from "node:path";
import personaFixture from "../fixtures/university/personas.json";
import { getAuthOrigin } from "../src/services/auth";
import { getDatabase } from "../src/services/database";
import { getServerEnv } from "../src/services/env";
import { checkReadiness } from "../src/services/readiness";
import { withRedis } from "../src/services/redis";
import { llmKeyHealth, studentLlmConfig } from "../src/services/student-llm";
import { aiStatus } from "../src/morph/server/ai-status";
import { clearHistory } from "../src/morph/server/memory";
import { bustSnapshot, readSnapshot } from "../src/morph/server/snapshot";

const reset = process.argv.includes("--reset");
const membershipInclude = { institution: true, grants: true, profile: { include: { department: true, cohort: { include: { programme: true } } } } } as const;
type Line = { ok: boolean | "warn"; text: string };
const lines: Line[] = [];
const say = (ok: Line["ok"], text: string) => lines.push({ ok, text });

/** The three demo students and what each one shows. Keys match fixtures/university/personas.json. */
const stories = [
  { key: "aarav", story: "B.Tech CSE sem 3: attendance short, coursework overdue", request: "plan my week" },
  { key: "ananya", story: "B.Tech ECE sem 5: top results, placement-ready", request: "plan my week" },
  { key: "kabir", story: "BBA sem 3: one backlog, fee instalment overdue", request: "how am I doing" },
] as const;

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("demo:check is for a local presentation only.");
  const origin = getAuthOrigin(); // Throws unless the auth origin is loopback, or HTTPS on a restricted demo host.
  const dbHost = new URL(getServerEnv().DATABASE_URL).hostname;
  if (!["127.0.0.1", "localhost", "[::1]", "::1"].includes(dbHost)) throw new Error("demo:check only targets a local database.");

  const ready = await checkReadiness();
  say(ready.postgres, "PostgreSQL reachable");
  say(ready.redis ? true : "warn", ready.redis ? "Redis reachable" : "Redis unreachable: Morph still works, but memory and caches are off (run npm run infra:up)");
  if (!ready.postgres) return;

  const db = getDatabase();
  let credentials: Record<string, unknown> = {};
  try { credentials = JSON.parse(fs.readFileSync(path.resolve(".local", "personas.json"), "utf8")).accounts ?? {}; } catch { /* reported below */ }

  if (reset) {
    const { count } = await db.rateLimit.deleteMany({});
    await withRedis((r) => r.del("cm:ai:down"), 0);
    say(true, `Reset: cleared ${count} rate-limit counters and the AI breaker`);
  }

  for (const s of stories) {
    const persona = personaFixture.personas.find((p) => p.key === s.key)!;
    const user = await db.user.findUnique({ where: { email: persona.email }, select: { id: true } });
    if (!user) { say(false, `${s.key}: account missing (run npm run portal:provision)`); continue; }
    if (!credentials[s.key]) say("warn", `${s.key}: no local sign-in entry in .local/personas.json (run npm run portal:provision -- --reset-passwords)`);
    const member = await db.membership.findFirst({ where: { userId: user.id, role: "student", status: "active" }, include: membershipInclude });
    if (!member) { say(false, `${s.key}: no active student membership`); continue; }
    if (reset) { await clearHistory(user.id); await bustSnapshot(user.id); }
    const snap = await readSnapshot(member as never, user.id);
    const below = snap.attendance.filter((a) => a.percent !== null && a.percent < 75);
    const exam = snap.exams[0];
    const facts = [
      snap.attendance.length ? `${snap.attendance.length} subjects` : "no enrolled subjects",
      below.length ? `below 75%: ${below.map((a) => `${a.code} ${Math.floor(a.percent! * 10) / 10}%`).join(", ")}` : snap.attendance.length ? "attendance on track" : "",
      exam ? `next exam ${exam.code} in ${exam.days} days` : "no upcoming exams",
      snap.results.gpa !== null ? `CGPA ${snap.results.gpa.toFixed(2)}` : "results pending",
    ].filter(Boolean).join(" · ");
    // Each story needs its own precondition, so the demo shows different layouts for the same product.
    const holds = s.key === "aarav" ? below.length > 0 : s.key === "ananya" ? !below.length && Boolean(exam) : snap.fees.overdue && snap.results.backlogs === 1;
    say(holds ? true : "warn", `${s.key} · ${s.story}: ${facts}${holds ? "" : " (story precondition not met; adjust the script)"}`);
  }

  const llm = studentLlmConfig(), ai = await aiStatus();
  say(ai === "on" ? true : "warn", ai === "on" ? `AI interpreter configured (${llm.model}, ${llmKeyHealth().configured} key${llm.keys.length === 1 ? "" : "s"} with failover); rules answer first`
    : ai === "offline" ? "AI interpreter tripped after a failure; rules are answering (clears in 2 minutes, or use --reset)"
    : "AI interpreter off: rules only. The scripted requests below all work without it");

  let server = "not running";
  try { const r = await fetch(new URL("/api/ready", origin), { signal: AbortSignal.timeout(2500) }); server = r.ok ? "ready" : `responded ${r.status}`; } catch { /* not running */ }
  say(server === "ready" ? true : "warn", `App server at ${origin}: ${server}${server === "ready" ? "" : " (npm run build && npm start, or npm run dev)"}`);

  const q = (text: string) => `${origin}/portal/student/morph?q=${encodeURIComponent(text)}`;
  console.log("\nCampusMorph demo check\n");
  for (const l of lines) console.log(`${l.ok === true ? "  ok  " : l.ok === "warn" ? " warn " : " FAIL "} ${l.text}`);
  console.log("\nScripted requests (sign in as each student first; see the demo script in README.md):");
  for (const s of stories) console.log(`  ${s.key.padEnd(7)} ${q(s.request)}`);
  if (lines.some((l) => l.ok === false)) process.exitCode = 1;
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Demo check failed."); process.exitCode = 1; })
  .finally(async () => { await getDatabase().$disconnect().catch(() => undefined); setTimeout(() => process.exit(), 50); });
