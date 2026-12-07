import { executeStudentWork } from "../../../domain/student-work";
import { requireUniversityRole } from "../../../services/university-access";
import { requireOrigin, readJson, json, errorResponse } from "../../../services/http";
import { bustSnapshot } from "../../../morph/server/snapshot";

/** Applies one validated change to the signed-in student's own work, then refreshes their cached snapshot. */
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const access = await requireUniversityRole(request.headers, "student");
    const result = await executeStudentWork(access, await readJson(request));
    await bustSnapshot(access.user.id);
    return json(result);
  } catch (e) {
    return errorResponse(e);
  }
}
