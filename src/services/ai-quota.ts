import { dayWindow, hashed, limitFromEnv, minuteWindow, reserveWindows, type Window } from "./rate-windows";

/**
 * Per-visitor limits on model calls, on top of the site-wide provider budget (LLM_REQUESTS_PER_MINUTE/DAY). They follow
 * the signed-in account and, when a trusted client-IP header is configured (AUTH_TRUSTED_IP_HEADER), the address, so
 * one visitor cannot spend the day's budget for everyone. Stored in PostgreSQL, so they hold without Redis.
 * When a limit is reached the request is answered by the rules instead; nothing fails.
 */
export function aiQuotaWindows(userId: string, ip: string | null, now = Date.now()): Window[] {
  const user = hashed("user:" + userId), windows: Window[] = [
    { key: `ai-account:minute:${user}`, window: minuteWindow(now), limit: limitFromEnv("AI_PER_ACCOUNT_MINUTE", 5, 60) },
    { key: `ai-account:day:${user}`, window: dayWindow(now), limit: limitFromEnv("AI_PER_ACCOUNT_DAY", 40, 2000) },
  ];
  if (ip) {
    const address = hashed("ip:" + ip);
    windows.push(
      { key: `ai-ip:minute:${address}`, window: minuteWindow(now), limit: limitFromEnv("AI_PER_IP_MINUTE", 10, 120) },
      { key: `ai-ip:day:${address}`, window: dayWindow(now), limit: limitFromEnv("AI_PER_IP_DAY", 80, 5000) },
    );
  }
  return windows;
}

export const reserveAiQuota = (userId: string, ip: string | null) => reserveWindows(aiQuotaWindows(userId, ip));
