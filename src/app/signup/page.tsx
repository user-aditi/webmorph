import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { EntryBrand } from "../../components/shell/logo";
import { VisitorSignUp } from "../../components/portal/visitor-sign-up";
import { getPortalAccess } from "../../services/portal-session";
import { demoStudents } from "../../services/demo-sign-in";
import { visitorSignUpEnabled } from "../../services/visitor-accounts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create a demo account · CampusMorph" };

/** Sign-up (docs/34 phase 2): a three-step builder with a live ID card. */
export default async function SignUpPage() {
  if (!visitorSignUpEnabled()) notFound();
  const access = await getPortalAccess();
  if (access) redirect(access.active ? "/portal/student" : "/portal");
  return <main className="entry entry-signup" id="main">
    <div className="entry-top"><EntryBrand/><span className="sp"/><Link href="/login">Sign in</Link></div>
    <header className="entry-head">
      <h1 id="signup-title" className="reveal-lines"><span><span>Your own <em>student</em>,</span></span>{" "}<span style={{ "--i": 1 } as React.CSSProperties}><span>to try freely.</span></span></h1>
      <p>Pick a situation to start from. You get a private copy of that student’s attendance, marks, fees and tasks: change anything, and nobody else sees it.</p>
    </header>
    <VisitorSignUp next="/portal/student" stories={demoStudents.map((d) => ({ ...d }))}/>
    <p className="note">Demo accounts are removed when the demo is reset. Already have one? <Link href="/login">Sign in</Link></p>
  </main>;
}
