import { describe, expect, it } from "vitest";
import { ago, learnedNotes } from "../src/morph/learned";
import type { StepId } from "../src/morph/catalog";

const now = Date.UTC(2026, 11, 5, 10);
const label = (id: StepId) => ({ notices: "Notices", fee_summary: "Fees", standing: "Attendance standing", recovery: "Recovery planner" } as Record<string, string>)[id] ?? id;
const layout = (shown: StepId[], dropped: StepId[] = []) => ({ steps: shown.map((id) => ({ id })) as never, dropped });
const prefs = (p: Partial<{ pinned: StepId[]; hidden: StepId[]; order: StepId[] }>) => ({ pinned: [], hidden: [], weight: {}, order: [], ...p });
const none = { helpful: 0, notHelpful: 0 };

describe("learned notes", () => {
  it("says nothing when nothing was learned", () => {
    expect(learnedNotes(prefs({}), [], none, layout(["standing"]), label, now)).toBeNull();
  });

  it("names a hidden step, when it was hidden, and offers to show it", () => {
    const l = learnedNotes(prefs({ hidden: ["notices"] }), [{ action: "hide", step: "notices", at: now - 2 * 86400000 }], none, layout(["standing"], ["notices"]), label, now)!;
    expect(l.recap).toBe(true);
    expect(l.heading).toBe("Since your last visit");
    expect(l.notes[0].text).toBe("Notices is hidden because you hid it 2 days ago.");
    expect(l.notes[0].undo).toEqual({ action: "unhide", step: "notices", label: "Show Notices" });
  });

  it("is a plain reminder, not a recap, right after the change", () => {
    const l = learnedNotes(prefs({ pinned: ["fee_summary"] }), [{ action: "pin", step: "fee_summary", at: now - 30000 }], none, layout(["fee_summary", "standing"]), label, now)!;
    expect(l.recap).toBe(false);
    expect(l.heading).toBe("Remembered for next time");
    expect(l.notes[0].text).toBe("Fees comes first because you pinned it just now.");
  });

  it("only mentions preferences that change this layout", () => {
    // Hidden but asked for explicitly (so shown), and pinned but not part of this view.
    expect(learnedNotes(prefs({ hidden: ["standing"], pinned: ["fee_summary"] }), [], none, layout(["standing"]), label, now)).toBeNull();
  });

  it("describes a saved order and feedback", () => {
    const changes = [{ action: "helpful", step: null, at: now - 3600000 }, { action: "up", step: "recovery" as StepId, at: now - 7200000 }];
    const l = learnedNotes(prefs({ order: ["recovery", "standing"] }), changes, { helpful: 2, notHelpful: 1 }, layout(["recovery", "standing"]), label, now)!;
    expect(l.notes.map((n) => n.text)).toEqual([
      "Your order is kept: you moved Recovery planner up 2 hours ago.",
      "You rated this layout helpful 2 times and “not quite” once, so the steps it showed rank a little higher. Older ratings count for less: half after two weeks.",
    ]);
    expect(l.notes[0].undo?.action).toBe("unorder");
  });

  it("says when a step ranks higher because the student keeps opening it", () => {
    const l = learnedNotes(prefs({}), [], { ...none, uses: { recovery: 3, standing: 1 } }, layout(["standing", "recovery"]), label, now)!;
    expect(l.notes.map((n) => n.text)).toEqual(["Recovery planner ranks a little higher because you opened it 3 times in the last two weeks."]);
  });

  it("treats preferences without a dated change as from an earlier visit", () => {
    expect(learnedNotes(prefs({ hidden: ["notices"] }), [], none, layout(["standing"], ["notices"]), label, now)!.recap).toBe(true);
  });

  it("formats elapsed time", () => {
    expect([0, 5, 60, 180, 1500, 4 * 1440].map((m) => ago(now - m * 60000, now))).toEqual(["just now", "5 minutes ago", "an hour ago", "3 hours ago", "yesterday", "4 days ago"]);
  });
});
