import { createHash, randomUUID } from "node:crypto";
import { getDatabase } from "./database";

/**
 * Fixed-window counters in PostgreSQL (the RateLimit table), so limits hold across processes and without Redis.
 * `reserveWindows` takes one unit from every window or from none: if any window is full, nothing is counted.
 */
export type Window = { key: string; window: bigint; limit: number };

export const minuteWindow = (now: number) => BigInt(Math.floor(now / 60_000) * 60_000);
export const dayWindow = (now: number) => BigInt(Math.floor(now / 86_400_000) * 86_400_000);
export const hourWindow = (now: number) => BigInt(Math.floor(now / 3_600_000) * 3_600_000);
/** A short one-way id for a user or an address, so counters never hold either in clear. */
export const hashed = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 32);

/** A whole-number setting from the environment, or `fallback`; out-of-range values fall back too. */
export function limitFromEnv(name: string, fallback: number, max: number) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : fallback;
}

export async function reserveWindows(windows: Window[]): Promise<boolean> {
  if (!windows.length) return true;
  const db = getDatabase();
  for (const w of windows) {
    try { await db.rateLimit.upsert({ where: { key: w.key }, create: { id: randomUUID(), key: w.key, count: 0, lastRequest: w.window }, update: {} }); }
    catch (e) {
      // Another request created the row first (unique key): fine, as long as the row now exists.
      if (!(typeof e === "object" && e !== null && "code" in e && e.code === "P2002") || !await db.rateLimit.findUnique({ where: { key: w.key }, select: { id: true } })) throw e;
    }
  }
  try {
    await db.$transaction(async (tx) => {
      for (const w of windows) {
        await tx.rateLimit.updateMany({ where: { key: w.key, lastRequest: { lt: w.window } }, data: { count: 0, lastRequest: w.window } });
        const changed = await tx.rateLimit.updateMany({ where: { key: w.key, lastRequest: w.window, count: { lt: w.limit } }, data: { count: { increment: 1 } } });
        if (!changed.count) throw new WindowFull();
      }
    });
    return true;
  } catch (e) { if (e instanceof WindowFull) return false; throw e; }
}
class WindowFull extends Error {}
