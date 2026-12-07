import { describe, expect, it } from "vitest";
import { detect } from "../src/morph/detect";
import { compose } from "../src/morph/compose";
import { livePreview } from "../src/morph/live-preview";

const inputs = { signals: {}, prefs: { pinned: [], hidden: [], weight: {} }, device: "desktop" as const, empty: [] };
const view = (q: string) => { const slots = detect(q).slots; return { slots, shown: compose(slots).steps.map((s) => s.id) }; };

describe("live transformation while refining", () => {
  it("marks a hidden step as leaving and keeps the rest in order", () => {
    const { slots, shown } = view("plan my week");
    const live = livePreview("hide classes", slots, shown, inputs)!;
    expect(live.leaving).toEqual(["next_classes"]);
    expect(live.order).not.toContain("next_classes");
    expect(live.incoming).toEqual([]);
  });
  it("shows steps an added objective brings in", () => {
    const { slots, shown } = view("any assignments pending");
    const live = livePreview("also show my exams", slots, shown, inputs)!;
    expect(live.incoming.length).toBeGreaterThan(0);
    // Added steps slot in by score; the steps already shown keep their order relative to each other.
    expect(live.order.filter((id) => shown.includes(id))).toEqual(shown.filter((id) => !live.leaving.includes(id)));
    expect(live.order[0]).toBe(shown[0]);
  });
  it("previews presentation changes without moving steps", () => {
    const { slots, shown } = view("plan my week");
    const live = livePreview("make it compact", slots, shown, inputs)!;
    expect(live.density).toBe("compact");
    expect(live.leaving).toEqual([]);
  });
  it("does nothing for short or no-op text", () => {
    const { slots, shown } = view("plan my week");
    expect(livePreview("hi", slots, shown, inputs)).toBeNull();
    expect(livePreview("thanks a lot", slots, shown, inputs)).toBeNull();
  });
});
