import { requireUser } from "../../../services/session";
import { createTask, listTasks } from "../../../domain/tasks";
import { bustSnapshot } from "../../../morph/server/snapshot";
import { json, errorResponse, requireOrigin, readJson } from "../../../services/http";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try { return json(await listTasks((await requireUser(request)).id)); }
  catch (error) { return errorResponse(error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(request); requireOrigin(request);
    const task = await createTask(user.id, await readJson(request));
    await bustSnapshot(user.id);
    return json(task, 201);
  } catch (error) { return errorResponse(error); }
}
