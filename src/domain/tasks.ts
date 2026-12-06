import { Prisma } from "../generated/prisma/client";
import { getDatabase } from "../services/database";
import { HttpError } from "../services/http";
import { taskCreateSchema, taskPatchSchema, taskDeleteSchema } from "../contracts/tasks";
const select = { id: true, title: true, dueDate: true, status: true, revision: true, createdAt: true } as const;
export function listTasks(ownerId: string) {
  return getDatabase().task.findMany({ where: { ownerId }, select, take: 100, orderBy: [{ createdAt: "desc" }, { id: "asc" }] });
}
export async function createTask(ownerId: string, input: unknown) {
  const data = taskCreateSchema.parse(input);
  try {
    return await getDatabase().task.create({ data: { ...data, ownerId }, select });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    const existing = await getDatabase().task.findUnique({ where: { ownerId_creationKey: { ownerId, creationKey: data.creationKey } } });
    if (!existing || existing.title !== data.title || existing.dueDate !== data.dueDate)
      throw new HttpError("VERSION_CONFLICT", 409);
    return getDatabase().task.findFirstOrThrow({ where: { id: existing.id, ownerId }, select });
  }
}
export async function readTask(ownerId: string, id: string) {
  const task = await getDatabase().task.findFirst({ where: { id, ownerId }, select });
  if (!task) throw new HttpError("NOT_FOUND", 404);
  return task;
}
export async function patchTask(ownerId: string, id: string, input: unknown) {
  const { revision, ...data } = taskPatchSchema.parse(input);
  try {
    return await getDatabase().task.update({
      where: { id, ownerId, revision }, data: { ...data, revision: { increment: 1 } }, select,
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2025") throw error;
    await readTask(ownerId, id);
    throw new HttpError("VERSION_CONFLICT", 409);
  }
}
export async function deleteTask(ownerId: string, id: string, input: unknown) {
  const { revision } = taskDeleteSchema.parse(input);
  const result = await getDatabase().task.deleteMany({ where: { id, ownerId, revision } });
  if (!result.count) { await readTask(ownerId, id); throw new HttpError("VERSION_CONFLICT", 409); }
  return { deleted: true };
}
