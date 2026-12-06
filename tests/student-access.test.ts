import {beforeEach,describe,expect,it,vi} from "vitest";
const mocks = vi.hoisted(() => ({session: vi.fn(), members: vi.fn(), getSession: vi.fn()}));
vi.mock("../src/services/database", () => ({getDatabase: () => ({session: {findFirst: mocks.session}, membership: {findMany: mocks.members}})}));
vi.mock("../src/services/auth", () => ({getAuth: () => ({api: {getSession: mocks.getSession}})}));
import {readUniversityAccess, requireUniversityRole} from "../src/services/university-access";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue({user: {id: "user", name: "Student"}, session: {id: "session"}});
  mocks.session.mockResolvedValue({id: "session", activeMembershipId: "old-faculty", accessRevision: 1});
  mocks.members.mockResolvedValue([{id: "student", role: "student", grants: []}]);
});
describe("student-only runtime access", () => {
  it("loads only active student memberships and recovers an old role selection without granting new access", async () => {
    const access = await readUniversityAccess(new Headers());
    expect(mocks.members.mock.calls[0][0].where).toEqual({userId: "user", status: "active", role: "student"});
    expect(access.active?.id).toBe("student");
  });
  it("denies an old non-student account with no active student membership", async () => {
    mocks.members.mockResolvedValue([]);
    await expect(requireUniversityRole(new Headers(), "student")).rejects.toMatchObject({status: 403});
  });
  it("does not serve any non-student role even to an authenticated student", async () => {
    for (const role of ["faculty", "staff", "admin"] as const)
      await expect(requireUniversityRole(new Headers(), role)).rejects.toMatchObject({status: 403});
  });
  it("denies expired or revoked sessions", async () => {
    mocks.session.mockResolvedValue(null);
    await expect(readUniversityAccess(new Headers())).rejects.toMatchObject({status: 401});
  });
});
