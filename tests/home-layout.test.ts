import { describe, expect, it } from "vitest";
import { arrangeHome, defaultHomeLayout, editHome, homeCards, normalizeHomeLayout, previewHome } from "../src/morph/home-layout";

const all = [...homeCards];

describe("Home layout", () => {
  it("normalizes anything into a complete layout", () => {
    expect(normalizeHomeLayout(null)).toEqual(defaultHomeLayout);
    const v = normalizeHomeLayout({ order: ["fees", "nope", "fees"], pinned: ["tasks"], hidden: ["tasks", "notices"], view: "huge" });
    expect(v.order[0]).toBe("fees");
    expect(new Set(v.order)).toEqual(new Set(homeCards));
    expect(v.hidden).toEqual(["notices"]); // a pinned card is never hidden
    expect(v.view).toBe("mosaic");
  });

  it("shows pinned cards first and leaves hidden ones out", () => {
    let l = editHome(defaultHomeLayout, all, { action: "pin", card: "notices" });
    l = editHome(l, all, { action: "hide", card: "cgpa" });
    const shown = arrangeHome(l, all);
    expect(shown[0]).toBe("notices");
    expect(shown).not.toContain("cgpa");
  });

  it("moves a card past its visible neighbour, never across the pinned band", () => {
    let l = editHome(defaultHomeLayout, all, { action: "hide", card: "exam" });
    l = editHome(l, all, { action: "down", card: "attendance" });
    expect(arrangeHome(l, all).slice(0, 2)).toEqual(["cgpa", "attendance"]);
    l = editHome(l, all, { action: "pin", card: "today" });
    expect(editHome(l, all, { action: "up", card: "today" })).toEqual(l);
    expect(editHome(l, all, { action: "up", card: "cgpa" })).toEqual(l);
  });

  it("previews a request: pinned stay first, needed cards next, hidden ones come back", () => {
    let l = editHome(defaultHomeLayout, all, { action: "pin", card: "tasks" });
    l = editHome(l, all, { action: "hide", card: "fees" });
    expect(previewHome(l, all, ["fees", "calendar"]).slice(0, 3)).toEqual(["tasks", "fees", "calendar"]);
  });

  it("resets to the usual order", () => {
    const l = editHome(editHome(defaultHomeLayout, all, { action: "view", view: "list" }), all, { action: "reset" });
    expect(l).toEqual(defaultHomeLayout);
  });
});
