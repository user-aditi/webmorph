import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { composeWith } from "../src/morph/engine/compose";
import { detectWith } from "../src/morph/engine/detect";
import { compose, studentCatalog } from "../src/morph/compose";
import { defaultSlots } from "../src/morph/catalog";
import { operations, opsWords } from "./fixtures/operations-domain";

const request = (q: string, prior: Parameters<typeof detectWith>[2] = null) => detectWith(opsWords, q, prior as never);
const ids = (layout: { steps: { id: string }[] }) => layout.steps.map((s) => s.id);

describe("the engine composes a domain it knows nothing about", () => {
  it("follows the brief's example: failed transactions → root cause → related events → resolution", () => {
    const d = request("Investigate today's failed transactions");
    expect(d.slots.intents[0]).toBe("investigate_failures");
    expect(d.needsModel).toBe(false);
    const layout = composeWith(operations, d.slots);
    expect(ids(layout)).toEqual(["failed_list", "root_cause", "related_events", "resolution"]);
    expect(layout.title).toBe("Investigate failures");
    expect(layout.steps[0].size).toBe("hero");
  });

  it("lets live signals add the most urgent step to an open-ended request", () => {
    const layout = composeWith(operations, request("how are things today").slots, { refund_queue: 0.9, root_cause: 0.4 });
    expect(ids(layout)[0]).toBe("refund_queue");
    expect(layout.steps[0].stage).toBe("Needs attention");
  });

  it("refines the view on screen with follow-ups", () => {
    const first = request("why are payments failing");
    const hidden = request("hide related events", first.slots);
    expect(hidden.followUp).toBe(true);
    expect(ids(composeWith(operations, hidden.slots))).not.toContain("related_events");
    const both = request("also show refunds", first.slots);
    expect(both.slots.intents).toEqual(["investigate_failures", "refunds"]);
    expect(ids(composeWith(operations, both.slots))).toEqual(expect.arrayContaining(["failed_list", "refund_queue"]));
  });

  it("puts the hottest step first in urgent mode, but never a step with manual controls", () => {
    const slots = request("urgent: failed payments").slots;
    expect(slots.urgent).toBe(true);
    const layout = composeWith(operations, { ...slots, intents: ["investigate_failures", "refunds"] }, { related_events: 0.95, incident_notes: 1 });
    expect(ids(layout)[0]).toBe("related_events");
  });

  it("applies preferences and the device the same way as in CampusMorph", () => {
    const slots = request("investigate failed transactions").slots;
    const pinned = composeWith(operations, slots, {}, { pinned: ["resolution"], hidden: ["related_events"], weight: {} });
    expect(ids(pinned)).toEqual(["resolution", "failed_list", "root_cause"]);
    const phone = composeWith(operations, { ...slots, intents: ["investigate_failures", "daily_health", "refunds"] }, {}, undefined, "mobile");
    expect(phone.steps.length).toBe(5);
    expect(phone.columns).toBe(1);
  });

  it("asks for help when its rules are unsure", () => {
    expect(request("hello there").needsModel).toBe(true);
  });
});

describe("the engine stays domain-free", () => {
  it("imports nothing outside src/morph/engine", () => {
    for (const file of readdirSync("src/morph/engine")) {
      const imports = [...readFileSync(`src/morph/engine/${file}`, "utf8").matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
      expect(imports.every((p) => p.startsWith("./")), file).toBe(true);
    }
  });

  it("is what CampusMorph runs: the student compose() is the engine with the student catalog", () => {
    const slots = { ...structuredClone(defaultSlots), intents: ["attendance_recovery" as const], skipTomorrow: true };
    expect(compose(slots, { recovery: 0.8 })).toEqual(composeWith(studentCatalog, slots, { recovery: 0.8 }));
  });
});
