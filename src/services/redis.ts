import { createClient } from "redis";
import { getServerEnv } from "./env";

// Redis is a disposable accelerator: plan cache, short-lived snapshots, adaptation memory
// and rate limits. Every caller must work when it is unavailable (returns null).
const make = (url: string) => createClient({ url, socket: { connectTimeout: 800, reconnectStrategy: (n: number) => (n > 3 ? false : 200) } });
export type Client = ReturnType<typeof make>;
const holder = globalThis as unknown as { __cmRedis?: { client: Client; ready: Promise<Client | null>; failedAt?: number } };

export async function getRedis(): Promise<Client | null> {
  const existing = holder.__cmRedis;
  if (existing?.client.isReady) return existing.client;
  if (existing && !existing.failedAt) return existing.ready;
  if (existing?.failedAt && Date.now() - existing.failedAt < 15_000) return null;
  let url: string;
  try { url = getServerEnv().REDIS_URL; } catch { return null; }
  const client = make(url);
  client.on("error", () => { /* never print connection URLs */ });
  const entry: NonNullable<typeof holder.__cmRedis> = {
    client,
    ready: client.connect().then(() => client).catch(() => { entry.failedAt = Date.now(); return null; }),
  };
  holder.__cmRedis = entry;
  return entry.ready;
}

/** Runs a Redis operation with a hard deadline; any failure yields the fallback. */
export async function withRedis<T>(work: (client: Client) => Promise<T>, fallback: T, timeoutMs = 300): Promise<T> {
  try {
    const client = await getRedis();
    if (!client) return fallback;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), timeoutMs); });
    try { return await Promise.race([work(client), deadline]); } finally { clearTimeout(timer); }
  } catch { return fallback; }
}
