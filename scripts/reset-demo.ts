// Returns the three example students to their seeded state, for a shared demo that anyone can use (README §14).
// Removes what visitors added (tasks, uploads, placement profile and applications, service requests), sign-in
// counters, the AI breaker and the students' Morph memory, and deletes every visitor account (DEMO_SIGNUP). `npm run demo:reset` then rebuilds the seeded records.
// Same database rules as the seeds: local, or the hosted demo with DEMO_SEED_REMOTE=true. Prints counts only.
import personaFixture from "../fixtures/university/personas.json";
import { demoStudents } from "../src/services/demo-sign-in";
import { getDatabase } from "../src/services/database";
import { getServerEnv } from "../src/services/env";
import { withRedis } from "../src/services/redis";
import { clearHistory } from "../src/morph/server/memory";
import { bustSnapshot } from "../src/morph/server/snapshot";
import { assertSeedTarget } from "./seed-target";
import { removeVisitors } from "../src/services/visitor-accounts";

async function main() {
  assertSeedTarget(getServerEnv().DATABASE_URL, "Demo reset");
  const db = getDatabase();
  const emails = demoStudents.map((s) => personaFixture.personas.find((p) => p.key === s.key)!.email);
  const users = await db.user.findMany({ where: { email: { in: emails } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  const members = (await db.membership.findMany({ where: { userId: { in: userIds }, role: "student" }, select: { id: true } })).map((m) => m.id);

  const counts = await db.$transaction(async (tx) => {
    const requests = (await tx.portalRequest.findMany({ where: { studentMembershipId: { in: members } }, select: { id: true } })).map((r) => r.id);
    await tx.portalRequestMessage.deleteMany({ where: { requestId: { in: requests } } });
    return {
      requests: (await tx.portalRequest.deleteMany({ where: { id: { in: requests } } })).count,
      tasks: (await tx.task.deleteMany({ where: { ownerId: { in: userIds } } })).count,
      files: (await tx.studentFile.deleteMany({ where: { studentMembershipId: { in: members } } })).count,
      applications: (await tx.studentCareerApplication.deleteMany({ where: { studentMembershipId: { in: members } } })).count,
      profiles: (await tx.studentCareerProfile.deleteMany({ where: { studentMembershipId: { in: members } } })).count,
      limits: (await tx.rateLimit.deleteMany({})).count,
    };
  }, { timeout: 60000 });
  const visitors = await removeVisitors();
  for (const id of visitors) { await clearHistory(id); await bustSnapshot(id); }
  await withRedis((r) => r.del("cm:ai:down"), 0);
  for (const id of userIds) { await clearHistory(id); await bustSnapshot(id); }
  console.log(`Demo reset for ${users.length} example students: ${counts.tasks} tasks, ${counts.files} uploads, ${counts.applications} applications, ${counts.profiles} placement profiles, ${counts.requests} requests and ${counts.limits} sign-in counters removed; ${visitors.length} visitor accounts deleted; Morph memory cleared.`);
}

main()
  .catch((e: unknown) => { console.error(e instanceof Error ? e.message : "Demo reset failed."); process.exitCode = 1; })
  .finally(async () => { await getDatabase().$disconnect().catch(() => undefined); process.exit(); });
