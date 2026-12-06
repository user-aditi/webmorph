import { z } from "zod";
import { getAuth, isDemoHost } from "../../../../services/auth";
import { errorResponse, HttpError, readJson, requireOrigin } from "../../../../services/http";
import { accountRetryAfter, clearSignInFailures, recordSignInFailure } from "../../../../services/account-limit";
export const dynamic = "force-dynamic";
const credentials = z.strictObject({ email: z.email().trim().toLowerCase().max(254), password: z.string().min(12).max(128) });
const signup = credentials.extend({ name: z.string().trim().min(1).max(80) });
export async function GET(request: Request) {
  try {
    if (new URL(request.url).pathname !== "/api/auth/get-session") throw new HttpError("NOT_FOUND", 404);
    const response = await getAuth().handler(request);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) { return errorResponse(error); }
}
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const path = new URL(request.url).pathname;
    const input = await readJson(request);
    let body: unknown;
    if (path === "/api/auth/sign-up/email" && isDemoHost()) throw new HttpError("NOT_FOUND", 404); // provisioned accounts only
    if (path === "/api/auth/sign-up/email") body = signup.parse(input);
    else if (path === "/api/auth/sign-in/email") {
      body = credentials.parse(input);
      // Too many failures for this account: refuse before checking the password (same answer for any email).
      const wait = await accountRetryAfter((body as { email: string }).email);
      if (wait > 0) return Response.json({ error: { code: "TOO_MANY_ATTEMPTS" } }, { status: 429, headers: { "Retry-After": String(wait), "Cache-Control": "private, no-store" } });
    }
    else if (path === "/api/auth/sign-out") body = z.strictObject({}).parse(input);
    else throw new HttpError("NOT_FOUND", 404);
    const response = await getAuth().handler(new Request(request.url, {
      method: "POST", headers: request.headers, body: JSON.stringify(body),
    }));
    if (path === "/api/auth/sign-in/email") {
      const email = (body as { email: string }).email;
      if (response.ok) await clearSignInFailures(email);
      else if (response.status === 401) await recordSignInFailure(email);
    }
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) { return errorResponse(error); }
}
