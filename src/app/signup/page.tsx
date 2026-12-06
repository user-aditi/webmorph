import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Logo } from "../../components/shell/app-shell";
import { VisitorSignUp } from "../../components/portal/visitor-sign-up";
import { getPortalAccess } from "../../services/portal-session";
import { demoStudents } from "../../services/demo-sign-in";
import { visitorSignUpEnabled } from "../../services/visitor-accounts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create a demo account · CampusMorph" };

export default async function SignUpPage() {
  if (!visitorSignUpEnabled()) notFound();
  const access = await getPortalAccess();
  if (access) redirect(access.active ? "/portal/student" : "/portal");
  return <main className="login-page" id="main">
    <section className="login-art" aria-label="About CampusMorph">
      <Link className="brand" href="/" aria-label="CampusMorph"><Logo/>Campus<em>Morph</em></Link>
      <div style={{ display: "grid", gap: 18 }}>
        <h1>Your own <em>student</em>, to try freely.</h1>
        <p>Pick a situation to start from. You get a private copy of that student’s attendance, marks, fees and tasks: change anything, and nobody else sees it.</p>
      </div>
      <small style={{ color: "#77746d", position: "relative" }}>Demonstration university · sample records · demo accounts are removed when the demo is reset.</small>
    </section>
    <div className="login-frame">
      <section className="login-card" aria-labelledby="signup-title">
        <div><p className="eyebrow">Demo account</p><h2 id="signup-title">Create an account.</h2></div>
        <VisitorSignUp next="/portal/student" stories={demoStudents.map((d) => ({ ...d }))}/>
        <div className="login-help"><p>Already have one, or want a ready example student? <Link className="text-link" href="/login">Sign in</Link></p></div>
      </section>
    </div>
  </main>;
}
