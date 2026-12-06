import { redirect } from "next/navigation";
import { requireSignedIn } from "../../services/portal-session";
export const dynamic = "force-dynamic";
export default async function PortalHome() {
  const access = await requireSignedIn("/portal/student");
  if (access.active?.role === "student") redirect("/portal/student");
  return <section className="portal-card"><h1>Student access needed</h1><p>This account has no active student membership. Ask the local project operator to check your access.</p></section>;
}
