// Test setup helper: clears persisted rate-limit counters so consecutive local test runs start fresh.
// Refuses anything other than a local database with a loopback auth origin.
import { getAuthOrigin } from "../src/services/auth";
import { getDatabase } from "../src/services/database";
import { getServerEnv } from "../src/services/env";
import { assertBrowserTestDatabase } from "./e2e-environment";
import { clearDismissed } from "../src/morph/server/memory";
import { getRedis } from "../src/services/redis";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to reset rate limits in production.");
  getAuthOrigin();
  assertBrowserTestDatabase(getServerEnv().DATABASE_URL);
  const { count } = await getDatabase().rateLimit.deleteMany({});
  console.log(`Cleared ${count} local rate-limit counters.`);
  // Attention cards dismissed in an earlier run come back, so the browser tests start from the same Home.
  const users = await getDatabase().user.findMany({ select: { id: true }, take: 500 });
  let cards = 0;
  for (const u of users) cards += await clearDismissed(u.id);
  console.log(`Restored ${cards} dismissed attention cards.`);
  await (await getRedis())?.quit().catch(() => undefined);
  await getDatabase().$disconnect();
}
main().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : "Rate-limit reset failed.");
  process.exitCode = 1;
  await getDatabase().$disconnect().catch(() => undefined);
});
