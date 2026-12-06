import { describe, expect, it, vi } from "vitest";
vi.mock("../src/services/redis", () => ({ withRedis: async (_fn: unknown, fallback: unknown) => fallback }));
import { compose } from "../src/morph/compose";
import { reorder } from "../src/morph/server/memory";
import { defaultSlots, intents, type Slots } from "../src/morph/catalog";

const slots = (patch: Partial<Slots>): Slots => ({ ...defaultSlots, ...patch });
const ids = (s: Slots, order?: Parameters<typeof compose>[2]) => compose(s, {}, order, "desktop").steps.map((x) => x.id);

describe("rank higher / lower", () => {
  const week = slots({ intents: ["week_plan"] });
  const base = ids(week);

  it("moves a step one place and keeps everything else", () => {
    expect(reorder(base, base[2], "up")).toEqual([base[0], base[2], base[1], ...base.slice(3)]);
    expect(reorder(base, base[0], "down")).toEqual([base[1], base[0], ...base.slice(2)]);
    expect(reorder(base, base[0], "up")).toBeNull();
    expect(reorder(base, base.at(-1)!, "down")).toBeNull();
  });

  it("a saved order overrides the workflow backbone, which used to ignore the arrows", () => {
    const order = reorder(base, base[2], "up")!;
    expect(ids(week, { pinned: [], hidden: [], weight: {}, order })).toEqual(order);
  });

  it("pinned steps still lead, and steps missing from the saved order keep their scored place", () => {
    const order = reorder(base, base[1], "down")!;
    const pinned = base[3];
    const result = ids(week, { pinned: [pinned], hidden: [], weight: {}, order });
    expect(result[0]).toBe(pinned);
    expect(result.filter((id) => id !== pinned)).toEqual(order.filter((id) => id !== pinned));
    // An order saved before a step existed in the view leaves that step where it was.
    const partial = ids(week, { pinned: [], hidden: [], weight: {}, order: [base[1], base[0]] });
    expect(partial).toEqual([base[1], base[0], ...base.slice(2)]);
  });

  it("is per objective: another intent's view is unaffected", () => {
    const fees = slots({ intents: ["fees"] });
    expect(ids(fees, { pinned: [], hidden: [], weight: {}, order: [...base].reverse() })).toEqual(intents.fees.workflow.map((w) => w.step));
  });
});
