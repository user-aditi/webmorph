import { createClient } from "redis";
import { getDatabase } from "./database";
import { getServerEnv } from "./env";
export async function checkReadiness() {
  const postgres = (async () => {
    await getDatabase().$queryRaw`SELECT 1`;
    return true;
  })();
  const redis = (async () => {
    const client = createClient({
      url: getServerEnv().REDIS_URL,
      socket: { connectTimeout: 2000, reconnectStrategy: false },
    });
    client.on("error", () => { /* Never print connection URLs. */ });
    try {
      await client.connect();
      return await client.ping() === "PONG";
    } finally {
      if (client.isOpen) client.destroy();
    }
  })();
  const results = await Promise.allSettled([postgres, redis]);
  return { postgres: results[0].status === "fulfilled" && results[0].value,
    redis: results[1].status === "fulfilled" && results[1].value };
}
