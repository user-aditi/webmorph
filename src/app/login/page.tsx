import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safePortalReturn } from "../../contracts/access";
import { getPortalAccess } from "../../services/portal-session";
import { LoginForm } from "../../components/portal/login-form";
import { SigninBackdrop, StudentCards } from "../../components/portal/entry";
import { EntryBrand } from "../../components/shell/logo";
import { demoSignInEnabled, demoStudents } from "../../services/demo-sign-in";
import { privateCopiesEnabled } from "../../services/demo-copies";
import { visitorSignUpEnabled } from "../../services/visitor-accounts";
import { intents, type IntentId } from "../../morph/catalog";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in · CampusMorph" };

// The background shows real workflows from the catalog: the request typed, then its first four stages.
const shown: IntentId[] = ["attendance_recovery", "exam_prep", "week_plan"];
const stories = shown.map((id) => ({ q: intents[id].examples[0], steps: intents[id].workflow.slice(0, 4).map((w) => w.stage) }));

/** Sign-in (docs/34 phase 2): headline and student flashcards on the left, the form upright on the right. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safePortalReturn((await searchParams).next);
  const access = await getPortalAccess();
  if (access) redirect(access.active ? next : "/portal");
  const cards = demoSignInEnabled();
  return <main className="entry" id="main">
    <div className="entry-grid" data-cards={cards || undefined}>
      <div className="entry-top"><EntryBrand/><span className="sp"/><Link href="/disclosures">About this demo</Link></div>
      <SigninBackdrop stories={stories}/>
      <header className="entry-head">
        <h1 className="reveal-lines"><span><span>A portal that</span></span>{" "}<span style={{ "--i": 1 } as React.CSSProperties}><span><em>rearranges itself</em> around you.</span></span></h1>
        <p>{cards ? "Sign in on the right, or tap a student card and step into their semester." : "Tell it what you are trying to get done, and your own records reorganise into one ordered workspace."}</p>
      </header>
      {cards && <StudentCards next={next} copies={privateCopiesEnabled()} students={demoStudents.map((d) => ({ ...d }))}/>}
      <section className="formcard" aria-labelledby="login-title">
        <div><p className="eyebrow">Student sign in</p><h2 id="login-title">Welcome back.</h2></div>
        <LoginForm next={next}/>
        <div className="links">{visitorSignUpEnabled() && <Link href="/signup">Create a demo account</Link>}<Link href="/account-help">Account help</Link></div>
        <p className="note">Demonstration university · sample records · not an official service</p>
      </section>
    </div>
  </main>;
}
