import { beforeEach, describe, expect, it, vi } from "vitest";
const model = vi.hoisted(() => ({ next: null as unknown, ready: true }));
vi.mock("../src/services/redis", async () => ({ withRedis: (await import("./fixtures/memory-redis")).memoryRedis.withRedis }));
vi.mock("../src/services/student-llm", () => ({ studentLlmConfig: () => ({ ready: model.ready }), IntentProviderError: class extends Error { category = "other"; } }));
vi.mock("../src/morph/server/llm", () => ({ interpretWithModel: async () => model.next }));
vi.mock("../src/services/ai-quota", () => ({ reserveAiQuota: async () => true }));
import { CLARIFY_BELOW, candidatesFrom, resolveIntent } from "../src/morph/server/resolve";
import { memoryRedis } from "./fixtures/memory-redis";
import { detect } from "../src/morph/detect";

const base = { intents: [], subjectQuery: null, targetBasisPoints: 7500, horizon: "month", skipTomorrow: false, density: "comfortable", textScale: "normal", contrast: false, urgent: false, hide: [], only: [] };
const run = (query: string) => resolveIntent({ query, prior: null, userId: "u1", enrolled: [] });

describe("clarify instead of guessing", () => {
  beforeEach(() => { memoryRedis.store.clear(); model.ready = true; model.next = { ...base, status: "supported", intents: ["week_plan"] }; });

  it("asks with choices when the model says the request is ambiguous", async () => {
    model.next = { ...base, status: "clarify", message: "Exams or fees?" };
    const r = await run("dates");
    expect(r.status).toBe("clarify");
    expect(r.message).toBe("Exams or fees?");
    expect(r.choices.length).toBeGreaterThanOrEqual(2);
    expect(r.slots.intents).toEqual([]);
  });

  it("asks when a short request names no objective, even with the model off", async () => {
    model.ready = false;
    const r = await run("help");
    expect(r.status).toBe("clarify");
    expect(r.choices).toEqual(expect.arrayContaining(["week_plan", "exam_prep"]));
  });

  it("asks between close objectives when the rules are unsure and no model decides", async () => {
    model.ready = false;
    const d = detect("deadlines");
    const c = candidatesFrom(d);
    if (d.confidence < CLARIFY_BELOW && c.length >= 2 && c[1].score >= c[0].score * 0.6) {
      const r = await run("deadlines");
      expect(r.status).toBe("clarify");
      expect(r.choices).toEqual(c.map((x) => x.intent));
    }
  });

  it("composes when the model decides, however unsure the rules were", async () => {
    const r = await run("organise things for me");
    expect(r.status).toBe("supported");
    expect(r.slots.intents).toEqual(["week_plan"]);
  });

  it("never asks about a confident request or an open question", async () => {
    model.ready = false;
    expect((await run("plan my week")).status).toBe("supported");
    expect((await run("upload my resume")).status).toBe("supported");
    expect((await run("when does the winter break start")).status).toBe("supported");
  });
});
