import { checkReadiness } from "../../../services/readiness";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const checks = await checkReadiness();
    const ready = checks.postgres && checks.redis;
    return Response.json({ status: ready ? "ready" : "unavailable", checks },
      { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
