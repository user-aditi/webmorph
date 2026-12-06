import { describe, expect, it } from "vitest";
import { taskCreateSchema, taskPatchSchema, taskDeleteSchema } from "../src/contracts/tasks";
const input = { title: " Prepare for exams ", dueDate: "2027-01-12", creationKey: "f25cc464-54c8-4607-9744-e6f987a7d538" };
describe("private task contracts", () => {
  it("normalizes titles and preserves date-only deadlines", () => {
    expect(taskCreateSchema.parse(input)).toEqual({ ...input, title: "Prepare for exams" });
    expect(taskCreateSchema.safeParse({ ...input, dueDate: "2027-02-30" }).success).toBe(false);
  });
  it("rejects forged ownership and privileged fields", () => {
    expect(taskCreateSchema.safeParse({ ...input, ownerId: "another-user" }).success).toBe(false);
    expect(taskPatchSchema.safeParse({ revision: 1, status: "completed", ownerId: "another-user" }).success).toBe(false);
  });
  it("requires bounded integer revisions and a nonempty edit", () => {
    expect(taskPatchSchema.safeParse({ revision: 1 }).success).toBe(false);
    expect(taskPatchSchema.safeParse({ revision: 1.5, status: "completed" }).success).toBe(false);
    expect(taskDeleteSchema.safeParse({ revision: 0 }).success).toBe(false);
  });
  it("requires an idempotency UUID and rejects oversized or empty titles", () => {
    expect(taskCreateSchema.safeParse({ ...input, creationKey: "unsafe-key" }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ ...input, title: " " }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ ...input, title: "x".repeat(201) }).success).toBe(false);
  });
});
