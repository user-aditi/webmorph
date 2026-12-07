import { redirect } from "next/navigation";
import { requireSignedIn } from "../../services/portal-session";
import { NoAccessScreen } from "../../components/shell/system-screen";
export const dynamic = "force-dynamic";
export default async function PortalHome() {
  const access = await requireSignedIn("/portal/student");
  if (access.active?.role === "student") redirect("/portal/student");
  return <NoAccessScreen/>;
}
