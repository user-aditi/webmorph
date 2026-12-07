import { requireUniversityRole } from "../../../services/university-access";
import { errorResponse } from "../../../services/http";
import { readSnapshot } from "../../../morph/server/snapshot";
import { calendarFile } from "../../../morph/ics";

/** The signed-in student's own exams and deadlines as an .ics download (D3). Session-only; no shareable link. */
export async function GET(request: Request) {
  try {
    const access = await requireUniversityRole(request.headers, "student");
    const snapshot = await readSnapshot(access.active!, access.user.id);
    return new Response(calendarFile(snapshot, new Date()), {
      headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="campusmorph-deadlines.ics"', "cache-control": "private, no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
