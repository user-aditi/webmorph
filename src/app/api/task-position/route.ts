import { z } from "zod";
import { requireUser } from "../../../services/session";
import { json, errorResponse, requireOrigin, readJson } from "../../../services/http";
import { stepIds } from "../../../morph/catalog";
import { saveLastTask } from "../../../morph/server/memory";
export const dynamic = "force-dynamic";

// The step a student reached in a multi-step task: request address, step names and position. No records.
// A plain endpoint (not a server action) so the browser can send it with keepalive while leaving the page.
const taskInput = z.strictObject({
  href: z.string().max(420), title: z.string().max(120), at: z.number().int().min(0).max(11),
  steps: z.array(z.strictObject({ id: z.enum(stepIds), stage: z.string().max(80), source: z.string().max(120) })).min(2).max(12),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser(request); requireOrigin(request);
    return json({ saved: await saveLastTask(user.id, taskInput.parse(await readJson(request))) });
  } catch (error) { return errorResponse(error); }
}
