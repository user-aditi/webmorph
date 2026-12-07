import { requireUniversityRole } from "../../../../services/university-access";
import { getDatabase } from "../../../../services/database";
import { HttpError, errorResponse } from "../../../../services/http";

/** Downloads one of the signed-in student's own files. Another student's id answers 404, never 403. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireUniversityRole(request.headers, "student");
    const { id } = await params;
    if (id.length > 100) throw new HttpError("NOT_FOUND", 404);

    const file = await getDatabase().studentFile.findFirst({ where: { id, studentMembershipId: access.active!.id } });
    if (!file) throw new HttpError("NOT_FOUND", 404);

    const extension = file.mime === "application/pdf" ? "pdf" : "docx";
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": file.mime,
        "Content-Disposition": `attachment; filename="document.${extension}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        Vary: "Cookie",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
