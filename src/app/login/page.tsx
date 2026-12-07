import Link from "next/link";
import { Logo } from "../../components/shell/app-shell";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safePortalReturn } from "../../contracts/access";
import { getPortalAccess } from "../../services/portal-session";
import { LoginForm } from "../../components/portal/login-form";
import { DemoSignIn } from "../../components/portal/demo-sign-in";
import { demoSignInEnabled, demoStudents } from "../../services/demo-sign-in";
import { privateCopiesEnabled } from "../../services/demo-copies";
import { visitorSignUpEnabled } from "../../services/visitor-accounts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in · CampusMorph" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safePortalReturn((await searchParams).next);
  const access = await getPortalAccess();
  if (access) redirect(access.active ? next : "/portal");
  return <main className="login-page" id="main">
    <section className="login-art" aria-label="About CampusMorph">
      <Link className="brand" href="/" aria-label="CampusMorph"><Logo/>Campus<em>Morph</em></Link>
      <div style={{ display: "grid", gap: 18 }}>
        <h1>A portal that <em>rearranges itself</em> around you.</h1>
        <p>Tell it what you are trying to get done. Attendance, exams, results, placements and fees reorganise into one ordered workspace — built from your own records.</p>
        <div className="login-flow" aria-label="Example workflow"><span>“Can I skip tomorrow?”</span><i>→</i><span>Where you stand</span><i>→</i><span>Recovery math</span><i>→</i><span>Classes to attend</span><i>→</i><span>Commit</span></div>
      </div>
      <small style={{ color: "#77746d", position: "relative" }}>Demonstration university · sample records · not an official institutional service.</small>
    </section>
    <div className="login-frame">
      <section className="login-card" aria-labelledby="login-title">
        <div><p className="eyebrow">Student sign in</p><h2 id="login-title">Welcome back.</h2></div>
        <LoginForm next={next}/>
        {demoSignInEnabled() && <DemoSignIn next={next} copies={privateCopiesEnabled()} students={demoStudents.map((d) => ({ ...d }))}/>}
        {visitorSignUpEnabled() && <p className="login-signup">New here? <Link className="text-link" href="/signup">Create your own demo account</Link> and pick a situation to start from.</p>}
        <div className="login-help"><p>Use your issued student email and password. Need access or a password reset? <Link className="text-link" href="/account-help">Account help</Link></p></div>
      </section>
    </div>
  </main>;
}
