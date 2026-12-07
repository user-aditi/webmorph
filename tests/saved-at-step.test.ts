import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../src/services/redis", async () => ({ withRedis: (await import("./fixtures/memory-redis")).memoryRedis.withRedis }));
import { memoryRedis } from "./fixtures/memory-redis";
import { readStepsReached, saveLastTask, viewKey } from "../src/morph/server/memory";

const steps = [{ id: "standing", stage: "Where you stand", source: "/portal/student/attendance" }, { id: "recovery", stage: "Recovery plan", source: "/portal/student/attendance" }, { id: "tasks", stage: "Plan it", source: "/portal/student/planner" }] as const;
beforeEach(() => { memoryRedis.store.clear(); memoryRedis.down = false; });

describe("saved views open at the step reached (D1)", () => {
  it("the same view gives the same key whatever the parameter order or a step hash", () => {
    expect(viewKey("/portal/student/morph?q=plan+my+week&s=abc")).toBe(viewKey("/portal/student/morph?s=abc&q=plan%20my%20week#step-tasks"));
    expect(viewKey("/portal/student/morph?q=plan+my+week&s=abc")).not.toBe(viewKey("/portal/student/morph?q=plan+my+week&s=abd"));
  });
  it("remembers the step reached per view and per student", async () => {
    await saveLastTask("u1", { href: "/portal/student/morph?q=skip&s=xyz", title: "Recovery", steps: [...steps], at: 1 });
    expect(await readStepsReached("u1", ["/portal/student/morph?s=xyz&q=skip", "/portal/student/morph?q=other"])).toEqual({ "/portal/student/morph?s=xyz&q=skip": "recovery" });
    expect(await readStepsReached("u2", ["/portal/student/morph?q=skip&s=xyz"])).toEqual({});
  });
  it("opens at the first step when nothing is remembered or Redis is down", async () => {
    memoryRedis.down = true;
    expect(await readStepsReached("u1", ["/portal/student/morph?q=skip&s=xyz"])).toEqual({});
  });
});
