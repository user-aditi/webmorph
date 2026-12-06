// Attendance is shown rounded down, so 74.96% never reads as "75.0%" next to a 75% rule.
export function attendancePercent(value: number | null | undefined, digits: 0 | 1 = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const f = 10 ** digits;
  return `${(Math.floor(value * f + 1e-9) / f).toFixed(digits)}%`;
}
