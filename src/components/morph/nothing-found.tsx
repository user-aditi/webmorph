// Full-page honest miss for Morph questions: says nothing was found, explains the scope, then guides.
import Link from "next/link";
import { morphHref } from "../../morph/slots";
import { Icon, type IconName } from "../ui/icon";
import type { Hit } from "../../morph/knowledge/search";

const tries: { q: string; icon: IconName; gives: string }[] = [
  { q: "Can I skip tomorrow?", icon: "pulse", gives: "Attendance after one more absence" },
  { q: "Prepare me for my next exam", icon: "exam", gives: "Dates, syllabus and practice papers" },
  { q: "When is the next holiday?", icon: "calendar", gives: "From the academic calendar" },
  { q: "What is the attendance policy?", icon: "shield", gives: "The rule, quoted with its source" },
  { q: "How much fee is pending?", icon: "wallet", gives: "Your balance and due date" },
  { q: "Status of my bonafide request", icon: "inbox", gives: "Your requests and how to apply" },
];
const pages: { href: string; icon: IconName; label: string }[] = [
  { href: "/portal/student/attendance", icon: "pulse", label: "Attendance" },
  { href: "/portal/student/exams", icon: "exam", label: "Exams" },
  { href: "/portal/student/fees", icon: "wallet", label: "Fees" },
  { href: "/portal/student/requests", icon: "inbox", label: "Requests" },
  { href: "/portal/student/campus", icon: "building", label: "Campus & resources" },
];
const kindLabel = { policy: "Policy", calendar: "Calendar", notice: "Notice", office: "Office", facility: "Facility", page: "Help" } as const;

export function NothingFound({ q, topic, nearby, topics }: { q: string; topic: string; nearby: Hit[]; topics: { title: string; href: string }[] }) {
  return <div className="morph nf">
    <section className="nf-hero" aria-labelledby="nf-title">
      <span className="nf-mark" aria-hidden="true"><Icon name="search" width={28} height={28}/><i/></span>
      <div>
        <p className="morph-query"><Icon name="spark" width={16} height={16} style={{ color: "var(--signal)", flex: "none" }}/><q>{q}</q></p>
        <h1 id="nf-title">Nothing found for “{topic}”</h1>
        <p className="nf-why">I don’t have anything about “{topic}” in the university’s published policies, calendar, notices or offices, or in your records. Morph answers campus questions and builds views from your own data. It doesn’t write code, browse the web or answer general knowledge.</p>
      </div>
    </section>

    {nearby.length > 0 && <section className="nf-section" aria-labelledby="nf-near">
      <h2 id="nf-near" className="nf-title">Closest matches</h2>
      <p className="nf-sub">These matched part of your question. They may not be what you meant.</p>
      <ul className="nf-near">{nearby.map((h) => <li key={h.doc.id}><Link href={h.doc.href}><span className="nf-kind">{kindLabel[h.doc.kind]}</span><b>{h.doc.title}</b>{h.doc.heading && <small>{h.doc.heading}</small>}</Link></li>)}</ul>
    </section>}

    <section className="nf-section" aria-labelledby="nf-try">
      <h2 id="nf-try" className="nf-title">Try asking instead</h2>
      <p className="nf-sub">Each one opens a view built from your records.</p>
      <ul className="nf-tries">{tries.map((t) => <li key={t.q}><Link href={morphHref(t.q)}><span className="service-icon"><Icon name={t.icon}/></span><span><b>“{t.q}”</b><small>{t.gives}</small></span><Icon name="arrow" width={16} height={16}/></Link></li>)}</ul>
    </section>

    <div className="nf-split">
      <section className="nf-section" aria-labelledby="nf-topics">
        <h2 id="nf-topics" className="nf-title">Topics I can answer</h2>
        <p className="nf-sub">Published rules, quoted with their source.</p>
        <ul className="nf-topics">{topics.slice(0, 12).map((t) => <li key={t.href}><Link href={t.href}><Icon name="shield" width={14} height={14}/>{t.title}</Link></li>)}
          <li><Link href="/portal/student/campus#calendar"><Icon name="calendar" width={14} height={14}/>Academic calendar & holidays</Link></li>
          <li><Link href="/contact"><Icon name="person" width={14} height={14}/>Offices & contacts</Link></li></ul>
      </section>
      <section className="nf-section" aria-labelledby="nf-pages">
        <h2 id="nf-pages" className="nf-title">Or go straight to</h2>
        <p className="nf-sub">Your pages, unchanged.</p>
        <ul className="nf-pages">{pages.map((p) => <li key={p.href}><Link href={p.href}><Icon name={p.icon} width={16} height={16}/>{p.label}<Icon name="arrow" width={14} height={14}/></Link></li>)}</ul>
      </section>
    </div>
  </div>;
}
