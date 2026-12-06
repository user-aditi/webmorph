import Link from "next/link";
import { requirePortalRole } from "../../../services/portal-session";
export default async function HelpPage() {
  await requirePortalRole("student", "/help");
  return <section className="portal-section"><h1>Student help</h1><p>Find course resources, campus contacts and help with your student account.</p><nav className="role-resource-links"><Link href="/account-help">Account help</Link><Link href="/contact">Office contacts</Link><Link href="/library">Library readings</Link></nav></section>;
}
