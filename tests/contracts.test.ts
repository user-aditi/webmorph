import { describe, expect, it } from "vitest";
import fixture from "../fixtures/synthetic/catalog.json";
import { catalogSchema } from "../src/contracts/catalog";
describe("academic dataset boundaries", () => {
  it("accepts coherent synthetic fixtures", () => expect(catalogSchema.safeParse(fixture).success).toBe(true));
  it("rejects mixing academic contexts", () => {
    const input = structuredClone(fixture); input.exams[0].contextId = "other-context";
    expect(catalogSchema.safeParse(input).success).toBe(false);
  });
  it("rejects unknown course references", () => {
    const input = structuredClone(fixture); input.exams[0].courseCode = "UNKNOWN";
    expect(catalogSchema.safeParse(input).success).toBe(false);
  });
  it("rejects relabeling synthetic facts as official", () => {
    expect(catalogSchema.safeParse({ ...fixture, context: { ...fixture.context, mode: "public_verified" } }).success).toBe(false);
  });
  it("rejects invalid dates and duplicate record IDs", () => {
    const input = structuredClone(fixture); input.exams[0].startsAt = "2027-02-30T09:00:00+05:30";
    expect(catalogSchema.safeParse(input).success).toBe(false);
    const duplicate = structuredClone(fixture); duplicate.exams[0].id = duplicate.courses[0].id;
    expect(catalogSchema.safeParse(duplicate).success).toBe(false);
  });
});
