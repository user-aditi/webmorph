import nextEnv from "@next/env";
import { z } from "zod";
nextEnv.loadEnvConfig(process.cwd());
const schema = z.strictObject({
  DATABASE_URL: z.url().refine((value) => /^postgres(ql)?:/.test(value), "PostgreSQL URL required"),
  REDIS_URL: z.url().refine((value) => /^rediss?:/.test(value), "Redis connection URL required"),
});
export function getServerEnv() {
  const result = schema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL, REDIS_URL: process.env.REDIS_URL,
  });
  if (!result.success) throw new Error("Missing or invalid server environment; see .env.example.");
  return result.data;
}
