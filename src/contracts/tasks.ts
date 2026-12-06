import { z } from "zod";
export const taskCreateSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  dueDate: z.iso.date().nullable(),
  creationKey: z.uuid(),
});
export const taskPatchSchema = z.strictObject({
  revision: z.number().int().positive().max(2147483646),
  title: z.string().trim().min(1).max(200).optional(),
  dueDate: z.iso.date().nullable().optional(),
  status: z.enum(["pending", "completed"]).optional(),
}).refine((input) => input.title !== undefined || input.dueDate !== undefined || input.status !== undefined, "Empty patch");
export const taskDeleteSchema = z.strictObject({ revision: z.number().int().positive().max(2147483646) });
