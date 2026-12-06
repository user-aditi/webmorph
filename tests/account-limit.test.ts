import { describe, expect, it } from "vitest";
import { ACCOUNT_FAILURES, ACCOUNT_WINDOW_MS, nextCount, retryAfter } from "../src/services/account-limit";

const at = (count: number, last: number) => ({ count, lastRequest: BigInt(last) });

describe("per-account sign-in limit", () => {
  it("allows attempts until the failure limit", () => {
    expect(retryAfter(null, 0)).toBe(0);
    expect(retryAfter(at(ACCOUNT_FAILURES - 1, 0), 1000)).toBe(0);
  });
  it("blocks for the rest of the window after the limit, counted from the last failure", () => {
    expect(retryAfter(at(ACCOUNT_FAILURES, 0), 60_000)).toBe((ACCOUNT_WINDOW_MS - 60_000) / 1000);
    expect(retryAfter(at(ACCOUNT_FAILURES, 0), ACCOUNT_WINDOW_MS)).toBe(0);
  });
  it("starts a new count after a quiet window", () => {
    expect(nextCount(null, 0)).toBe(1);
    expect(nextCount(at(3, 0), ACCOUNT_WINDOW_MS - 1)).toBe(4);
    expect(nextCount(at(ACCOUNT_FAILURES, 0), ACCOUNT_WINDOW_MS)).toBe(1);
  });
});
