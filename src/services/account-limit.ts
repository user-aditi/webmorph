import { createHash, randomUUID } from "node:crypto";
import { getDatabase } from "./database";

/**
 * Per-account sign-in failure limit (P-020). The per-minute limit in Better Auth is per client IP, or shared when no
 * trusted IP header is configured; this one follows the account, so guessing one student's password from many
 * addresses is still stopped. It applies to any email, existing or not, so it does not reveal which accounts exist.
 * Counters live in the same table as Better Auth's, so the local reset scripts clear them too.
 */
export const ACCOUNT_FAILURES = 5;
export const ACCOUNT_WINDOW_MS = 15 * 60_000;

const keyFor = (email: string) => "account-sign-in:" + createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 40);

type Row = { count: number; lastRequest: bigint } | null;

/** Seconds until the account may try again (0 when it may try now). The window runs from the last failure. */
export function retryAfter(row: Row, now: number) {
  if (!row || row.count < ACCOUNT_FAILURES) return 0;
  const left = Number(row.lastRequest) + ACCOUNT_WINDOW_MS - now;
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

/** The failure count after one more failure: a failure after a quiet window starts a new count. */
export function nextCount(row: Row, now: number) {
  return row && now - Number(row.lastRequest) < ACCOUNT_WINDOW_MS ? row.count + 1 : 1;
}

export async function accountRetryAfter(email: string, now = Date.now()) {
  const row = await getDatabase().rateLimit.findUnique({ where: { key: keyFor(email) }, select: { count: true, lastRequest: true } });
  return retryAfter(row, now);
}

export async function recordSignInFailure(email: string, now = Date.now()) {
  const db = getDatabase(), key = keyFor(email);
  const row = await db.rateLimit.findUnique({ where: { key }, select: { count: true, lastRequest: true } });
  const count = nextCount(row, now);
  await db.rateLimit.upsert({ where: { key }, create: { id: randomUUID(), key, count, lastRequest: BigInt(now) }, update: { count, lastRequest: BigInt(now) } });
}

export async function clearSignInFailures(email: string) {
  await getDatabase().rateLimit.deleteMany({ where: { key: keyFor(email) } });
}
