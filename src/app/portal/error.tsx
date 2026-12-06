"use client";
import Link from "next/link";
export default function PortalError({reset}:{reset:()=>void}){return <section className="portal-card"><h1>Your workspace could not be loaded</h1><p>The service is unavailable right now. No missing records have been replaced with zero counts.</p><button className="primary-button" onClick={reset}>Try again</button><p><Link className="text-link" href="/portal">Return to your portal</Link></p></section>;}
