import { describe, expect, it } from "vitest";
import { hasCapability, safePortalReturn, switchMembershipSchema, universityRoleSchema } from "../src/contracts/access";

describe("university access contract", () => {
  const scoped = [{ capability: "services.review", departmentId: "dept-cse" }];
  const wide = [{ capability: "content.publish", departmentId: null }];

  it("denies by default when no grant matches", () => {
    expect(hasCapability([], "memberships.read")).toBe(false);
    expect(hasCapability(scoped, "content.publish", "dept-cse")).toBe(false);
  });

  it("requires a matching department for a department-scoped grant", () => {
    expect(hasCapability(scoped, "services.review", "dept-cse")).toBe(true);
    expect(hasCapability(scoped, "services.review", "dept-mgmt")).toBe(false);
    expect(hasCapability(scoped, "services.review")).toBe(false);
    expect(hasCapability(scoped, "services.review", "")).toBe(false);
  });

  it("treats a null department as an institution-wide grant", () => {
    expect(hasCapability(wide, "content.publish")).toBe(true);
    expect(hasCapability(wide, "content.publish", "dept-cse")).toBe(true);
  });

  it("allows only allowlisted same-origin portal return paths", () => {
    expect(safePortalReturn("/portal/student")).toBe("/portal/student");
    expect(safePortalReturn("/portal/student/planner")).toBe("/portal/student/planner");
    for(const page of ["workspace","academics","attendance","exams","placements","resources","profile","campus","services"])expect(safePortalReturn("/portal/student/"+page)).toBe("/portal/student/"+page);
    for (const value of ["https://evil.example/portal", "//evil.example", "/portal/../api", "/portal/student?x=1", "/api/tasks", "/portal/staff", "/portal/admin", "/portal/faculty/teaching/group", 7, null, undefined])
      expect(safePortalReturn(value)).toBe("/portal");
    for (const page of ["/policies", "/policies/attendance", "/notices", "/academics/courses", "/portal/student/morph"]) expect(safePortalReturn(page)).toBe(page);
    for (const value of ["/policies/../api", "/policies?next=//evil", "/policies//evil.example", "/policiesx", "/notices/a/b"]) expect(safePortalReturn(value)).toBe("/portal");
  });

  it("rejects client-chosen roles and extra switch fields", () => {
    expect(universityRoleSchema.safeParse("superuser").success).toBe(false);
    expect(switchMembershipSchema.safeParse({ membershipId: "m1", role: "admin" }).success).toBe(false);
    expect(switchMembershipSchema.safeParse({ membershipId: "" }).success).toBe(false);
  });
});
