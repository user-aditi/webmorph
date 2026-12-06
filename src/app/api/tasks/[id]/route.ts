import { requireUser } from "../../../../services/session";
import { readTask, patchTask, deleteTask } from "../../../../domain/tasks";
import { bustSnapshot } from "../../../../morph/server/snapshot";
import { json, errorResponse, requireOrigin, readJson, HttpError } from "../../../../services/http";
type Context = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";
async function handle(request: Request, context: Context, method: "GET" | "PATCH" | "DELETE") {
  try {
    const user = await requireUser(request);
    const { id } = await context.params;
    if (id.length > 100) throw new HttpError("INVALID_INPUT", 400);
    if (method === "GET") return json(await readTask(user.id, id));
    requireOrigin(request);
    const input = await readJson(request);
    const result = method === "PATCH" ? await patchTask(user.id, id, input) : await deleteTask(user.id, id, input);
    await bustSnapshot(user.id);
    return json(result);
  } catch (error) { return errorResponse(error); }
}
export const GET = (request: Request, context: Context) => handle(request, context, "GET");
export const PATCH = (request: Request, context: Context) => handle(request, context, "PATCH");
export const DELETE = (request: Request, context: Context) => handle(request, context, "DELETE");
