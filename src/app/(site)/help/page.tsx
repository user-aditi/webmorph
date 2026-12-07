import Link from "next/link";
import { requirePortalRole } from "../../../services/portal-session";
import { Icon, type IconName } from "../../../components/ui/icon";
export const metadata = { title: "Help" };

const routes: { href: string; icon: IconName; title: string; text: string }[] = [
  { href: "/account-help", icon: "person", title: "Account help", text: "Signing in and student access." },
  { href: "/contact", icon: "building", title: "Office contacts", text: "Who handles fees, exams, certificates and more." },
  { href: "/library", icon: "book", title: "Library readings", text: "Search course readings by words or code." },
  { href: "/policies", icon: "shield", title: "Rules and policies", text: "Attendance, exams, fees, hostel." },
];

// A small help centre (docs/34 phase 4): ask Morph first, then the four places most questions end up.
export default async function HelpPage() {
  await requirePortalRole("student", "/help");
  return <>
    <header className="page-heading"><div><h1>Help</h1><p>Ask a question in your own words, or go straight to the right place.</p></div></header>
    <div className="help-grid">
      <form className="help-ask" action="/portal/student" method="get" role="search">
        <label htmlFor="help-q"><b>Ask a question</b><small>Answers come from the published rules and calendar, with their sources.</small></label>
        <span><input id="help-q" name="q" autoComplete="off" maxLength={300} required placeholder="What is the attendance policy?"/><button className="primary-button">Ask</button></span>
      </form>
      <ul className="help-routes stagger">{routes.map((r, i) => <li key={r.href} style={{ "--i": i } as React.CSSProperties}>
        <Link className="link-card" href={r.href}><span className="link-card-icon"><Icon name={r.icon}/></span><div><h2>{r.title}</h2><p>{r.text}</p></div><span className="link-card-go"><Icon name="arrow"/></span></Link>
      </li>)}</ul>
    </div>
  </>;
}
