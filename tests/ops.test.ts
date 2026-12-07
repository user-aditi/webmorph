import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../src/services/redis", async () => ({ withRedis: (await import("./fixtures/memory-redis")).memoryRedis.withRedis }));
import { memoryRedis } from "./fixtures/memory-redis";
import { readOps, recordPhases, recordResolution } from "../src/morph/server/ops";

const now = Date.UTC(2026, 11, 7, 10, 30);
beforeEach(() => { memoryRedis.store.clear(); memoryRedis.down = false; delete process.env.MORPH_OPS; });

describe("operations counters (F3)", () => {
  it("sums the last 24 hours by outcome, with cache hit rate and average model time", async () => {
    for (const o of ["rules", "rules", "follow-up", "cache", "fallback"] as const) await recordResolution(o, 3, now);
    await recordResolution("model", 900, now - 3_600_000 * 5);
    await recordResolution("model", 500, now);
    await recordResolution("model", 100, now - 3_600_000 * 30); // older than 24 hours: not counted
    const ops = await readOps(now);
    expect(ops).toEqual({ requests: 7, byOutcome: { rules: 2, "follow-up": 1, model: 2, cache: 1, fallback: 1 }, modelCalls: 2, cacheHitRate: 1 / 3, modelAvgMs: 700, phases: null });
  });
  it("stores counts only, keyed by hour, and nothing for the evaluation runner", async () => {
    await recordResolution("model", 400, now);
    expect([...memoryRedis.store.keys()].every((k) => /^cm:ops:\d+:(rules|follow-up|model|cache|fallback|modelMs)$/.test(k))).toBe(true);
    expect([...memoryRedis.store.values()].every((v) => /^\d+$/.test(v))).toBe(true);
    process.env.MORPH_OPS = "off";
    memoryRedis.store.clear();
    await recordResolution("model", 400, now);
    expect(memoryRedis.store.size).toBe(0);
  });
  it("averages server time per composed view by phase", async () => {
    await recordPhases({ records: 40, interpret: 2, compose: 0.25 }, now);
    await recordPhases({ records: 20, interpret: 4, compose: 0.75 }, now);
    expect((await readOps(now))!.phases).toEqual({ views: 2, recordsMs: 30, interpretMs: 3, composeMs: 0.5 });
  });
  it("says nothing rather than zero when Redis is down", async () => {
    memoryRedis.down = true;
    expect(await readOps(now)).toBeNull();
  });
});
