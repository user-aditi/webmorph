import { z } from "zod";
import { clientIp } from "../../../services/auth-ip";
import { errorResponse, HttpError, readJson, requireOrigin } from "../../../services/http";
import { createVisitor, storyKeys, VisitorError, visitorSignUpEnabled } from "../../../services/visitor-accounts";

export const dynamic = "force-dynamic";
const input = z.strictObject({
  name: z.string().trim().min(1).max(80),
  email: z.email().trim().toLowerCase().max(254),
  password: z.string().min(12).max(128),
  story: z.enum(storyKeys),
});

/** Creates a demonstration visitor account with a private copy of the chosen example student's records, signed in. */
export async function POST(request: Request) {
  try {
    if (!visitorSignUpEnabled()) throw new HttpError("NOT_FOUND", 404);
    requireOrigin(request);
    const body = input.parse(await readJson(request));
    if (body.email.endsWith("@example.invalid")) throw new VisitorError("EMAIL_TAKEN", 409); // the example people's domain
    const signedIn = await createVisitor({ ...body, ip: clientIp(request.headers), headers: request.headers });
    // Keep only the session cookie (HttpOnly); the session token never goes into a body that page scripts can read.
    const response = Response.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
    for (const cookie of signedIn.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
    return response;
  } catch (error) {
    if (error instanceof VisitorError) return Response.json({ error: { code: error.code } }, { status: error.status, headers: { "Cache-Control": "private, no-store" } });
    return errorResponse(error);
  }
}
