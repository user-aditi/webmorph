import { getAuth, getAuthOrigin } from "../../../services/auth";
import { demoCredentials, demoSignInEnabled } from "../../../services/demo-sign-in";

export async function POST(request: Request) {
  if (!demoSignInEnabled()) return new Response(null, { status: 404 });
  // Same-origin only, so another site cannot sign a visitor in as an example student.
  if (request.headers.get("origin") !== getAuthOrigin()) return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null) as { key?: unknown } | null;
  const account = typeof body?.key === "string" ? demoCredentials(body.key) : null;
  if (!account) return Response.json({ error: "Unknown or unprovisioned example student." }, { status: 400 });
  return getAuth().api.signInEmail({ body: { email: account.email, password: account.password }, headers: request.headers, asResponse: true });
}
