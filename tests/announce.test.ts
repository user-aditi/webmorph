import { describe, expect, it } from "vitest";
import { layoutAnnouncement } from "../src/morph/announce";
import { compose } from "../src/morph/compose";
import { detect } from "../src/morph/detect";

describe("layout announcements (C3)", () => {
  it("says the objective, how many steps and which comes first, from the composed layout", () => {
    const layout = compose(detect("can I skip tomorrow").slots);
    const said = layoutAnnouncement(layout.title, layout.steps.map((s) => s.stage));
    expect(said).toBe(`Layout changed for ${layout.title.charAt(0).toLowerCase()}${layout.title.slice(1)}: ${layout.steps.length} steps, ${layout.steps[0].stage} first.`);
  });
  it("mentions urgent ordering and handles one or no steps", () => {
    expect(layoutAnnouncement("Fees", ["Fee summary"], true)).toBe("Layout changed for fees: 1 step, Fee summary first, most urgent first.");
    expect(layoutAnnouncement("Fees", [])).toBe("Fees: nothing to show.");
  });
});
