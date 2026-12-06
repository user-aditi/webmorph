/**
 * 95 % Wilson score interval for k successes out of n, in whole percent. On a set of about 120 requests a
 * single accuracy figure is uncertain by several points; the evaluation page shows this range beside it.
 */
export function wilson(k: number, n: number, z = 1.96): { low: number; high: number } | null {
  if (!n || k < 0 || k > n) return null;
  const p = k / n, z2 = z * z, d = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / d, half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / d;
  return { low: Math.max(0, Math.round((centre - half) * 100)), high: Math.min(100, Math.round((centre + half) * 100)) };
}

/** The interval for a percentage the runner reported (rounded to 0.1) over n cases. */
export const wilsonFromPercent = (percent: number | null, n: number) => (percent === null ? null : wilson(Math.round((percent / 100) * n), n));
