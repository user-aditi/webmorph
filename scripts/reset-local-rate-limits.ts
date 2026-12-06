// Test setup helper: clears persisted rate-limit counters so consecutive local test runs start fresh.
// Refuses anything other than a local database with a loopback auth origin.
import { getAuthOrigin } from "../src/services/auth";
import { getDatabase } from "../src/services/database";
import { getServerEnv } from "../src/services/env";
import { assertBrowserTestDatabase } from "./e2e-environment";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to reset rate limits in production.");
  getAuthOrigin();
  assertBrowserTestDatabase(getServerEnv().DATABASE_URL);
  const { count } = await getDatabase().rateLimit.deleteMany({});
  console.log(`Cleared ${count} local rate-limit counters.`);
  await getDatabase().$disconnect();
}
main().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : "Rate-limit reset failed.");
  process.exitCode = 1;
  await getDatabase().$disconnect().catch(() => undefined);
});
