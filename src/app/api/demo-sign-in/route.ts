import { getAuth, getAuthOrigin } from "../../../services/auth";
import { privateCopiesEnabled, signInAsCopy } from "../../../services/demo-copies";
import { demoCredentials, demoSignInEnabled, demoStudents } from "../../../services/demo-sign-in";
import { VisitorError, type StoryKey } from "../../../services/visitor-accounts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!demoSignInEnabled()) return new Response(null, { status: 404 });
  // Same-origin only, so another site cannot sign a visitor in as an example student.
  if (request.headers.get("origin") !== getAuthOrigin()) return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null) as { key?: unknown } | null;
  const key = typeof body?.key === "string" && demoStudents.some((s) => s.key === body.key) ? body.key as StoryKey : null;

  // A private copy of the student when the demo is set up for it (G2); the shared account if one cannot be made.
  if (key && privateCopiesEnabled()) {
    try {
      const signedIn = await signInAsCopy(key, request.headers);
      // Keep only the session cookie (HttpOnly); the session token never goes into a body page scripts can read.
      const response = Response.json({ ok: true, account: "copy" }, { headers: { "Cache-Control": "private, no-store" } });
      for (const cookie of signedIn.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
      return response;
    } catch (error) {
      if (!(error instanceof VisitorError)) console.error("Private demo copy failed; signing in to the shared account.", error instanceof Error ? error.name : "error");
    }
  }

  const account = key ? demoCredentials(key) : null;
  if (!account) return Response.json({ error: "Unknown or unprovisioned example student." }, { status: 400 });
  const shared = await getAuth().api.signInEmail({ body: { email: account.email, password: account.password }, headers: request.headers, asResponse: true });
  if (privateCopiesEnabled() && shared.ok) shared.headers.set("X-Demo-Account", "shared");
  return shared;
}
