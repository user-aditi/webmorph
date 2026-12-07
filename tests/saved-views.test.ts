import { beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ savedView: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), upsert: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() } }));
vi.mock("../src/services/database", () => ({ getDatabase: () => db }));
import { deleteView, listSavedViews, renameView, saveView, SAVED_VIEW_LIMIT } from "../src/domain/saved-views";
import { encodeSlots } from "../src/morph/slots";
import { detect } from "../src/morph/detect";
import type { WorkMember } from "../src/domain/portal-work-queries";

const me = { id: "own", institutionId: "campus", role: "student", status: "active" } as WorkMember;
const slots = encodeSlots(detect("plan my week").slots);
beforeEach(() => {
  vi.clearAllMocks();
  db.savedView.findMany.mockResolvedValue([]); db.savedView.findUnique.mockResolvedValue(null); db.savedView.count.mockResolvedValue(0);
  db.savedView.upsert.mockResolvedValue({}); db.savedView.updateMany.mockResolvedValue({ count: 1 }); db.savedView.deleteMany.mockResolvedValue({ count: 1 });
});

describe("saved views (D1)", () => {
  it("every read and write is scoped to the signed-in student's own membership", async () => {
    await listSavedViews(me);
    await saveView(me, { name: "Exam week", query: "plan my week", slots });
    await renameView(me, { id: "v1", name: "Finals" });
    await deleteView(me, { id: "v1" });
    expect(db.savedView.findMany.mock.calls[0][0].where).toEqual({ studentMembershipId: "own" });
    expect(db.savedView.upsert.mock.calls[0][0].create).toMatchObject({ studentMembershipId: "own", name: "Exam week" });
    expect(db.savedView.updateMany.mock.calls[0][0].where).toEqual({ id: "v1", studentMembershipId: "own" });
    expect(db.savedView.deleteMany.mock.calls[0][0].where).toEqual({ id: "v1", studentMembershipId: "own" });
  });

  it("another student's view is not found, not changed: rename and delete match nothing", async () => {
    db.savedView.updateMany.mockResolvedValue({ count: 0 }); db.savedView.deleteMany.mockResolvedValue({ count: 0 });
    await expect(renameView(me, { id: "someone-elses", name: "Mine now" })).rejects.toMatchObject({ status: 404 });
    await expect(deleteView(me, { id: "someone-elses" })).rejects.toMatchObject({ status: 404 });
  });

  it("refuses forged owners, invalid views, non-students and too many views", async () => {
    await expect(saveView(me, { name: "x", query: "q", slots, studentMembershipId: "other" })).rejects.toThrow();
    await expect(saveView(me, { name: "x", query: "q", slots: "not-a-view" })).rejects.toMatchObject({ status: 400 });
    await expect(listSavedViews({ ...me, role: "faculty" } as WorkMember)).rejects.toMatchObject({ status: 403 });
    db.savedView.count.mockResolvedValue(SAVED_VIEW_LIMIT);
    await expect(saveView(me, { name: "One more", query: "plan my week", slots })).rejects.toMatchObject({ status: 409 });
    expect(db.savedView.upsert).not.toHaveBeenCalled();
  });

  it("opens a saved view with re-validated slots, and says so when it no longer matches the catalog", async () => {
    db.savedView.findMany.mockResolvedValue([
      { id: "v1", name: "Week", query: "plan my week", slots, updatedAt: new Date() },
      { id: "v2", name: "Old", query: "old request", slots: "eyJpbnRlbnRzIjpbImdvbmUiXX0", updatedAt: new Date() },
    ]);
    const [ok, stale] = await listSavedViews(me);
    expect(ok.href).toBe(`/portal/student/morph?${new URLSearchParams({ q: "plan my week", s: slots })}`);
    expect(stale.href).toBeNull();
  });
});
