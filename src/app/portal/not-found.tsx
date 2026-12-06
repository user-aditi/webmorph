import Link from "next/link";
export default function PortalNotFound(){return <section className="portal-card"><h1>This record is unavailable</h1><p>It may have been archived, or your account may not have access.</p><Link className="primary-button" href="/portal">Return to your portal</Link></section>;}
