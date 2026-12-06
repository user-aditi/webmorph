import Link from "next/link";
export default function StudentResourceNotFound() {
  return <section className="portal-card"><h1>This resource is unavailable</h1><p>It may have been archived or moved.</p><Link className="text-link" href="/portal/student">Return to your overview</Link></section>;
}
