import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { getServerEnv } from "./env";
const globalDatabase = globalThis as unknown as { webmorphPrisma?: PrismaClient };
export function getDatabase() {
  if (!globalDatabase.webmorphPrisma) {
    const adapter = new PrismaPg({
      connectionString: getServerEnv().DATABASE_URL,
      connectionTimeoutMillis: 3000,
      query_timeout: 5000,
    });
    globalDatabase.webmorphPrisma = new PrismaClient({ adapter, log: [] });
  }
  return globalDatabase.webmorphPrisma;
}
