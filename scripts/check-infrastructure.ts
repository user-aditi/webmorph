import { checkReadiness } from "../src/services/readiness";
import { getDatabase } from "../src/services/database";
try {
  const status = await checkReadiness();
  console.log(JSON.stringify(status));
  if (!status.postgres || !status.redis) process.exitCode = 1;
} catch {
  console.error("Infrastructure check failed. Verify local environment and services.");
  process.exitCode = 1;
} finally {
  await getDatabase().$disconnect();
}
