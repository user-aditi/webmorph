import Link from "next/link";

export function Breadcrumbs({ trail }: { trail: { href?: string; label: string }[] }) {
  return <nav className="breadcrumbs" aria-label="Breadcrumb">
    <ol>
      {trail.map((item, i) => <li key={i}>
        {item.href && i < trail.length - 1 ? <Link href={item.href}>{item.label}</Link> : <span aria-current={i === trail.length - 1 ? "page" : undefined}>{item.label}</span>}
      </li>)}
    </ol>
  </nav>;
}

export function PageIntro({ kicker, title, children }: { kicker?: string; title: string; children?: React.ReactNode }) {
  return <header className="page-intro">
    {kicker && <p className="page-kicker">{kicker}</p>}
    <h1>{title}</h1>
    {children && <div className="page-lead">{children}</div>}
  </header>;
}

export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return <dl className="facts">{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function Unavailable({ what }: { what: string }) {
  return <div className="site-card" role="status">
    <h2>{what} is unavailable right now</h2>
    <p>The university catalogue could not be read. Nothing is shown rather than out-of-date information. Try again in a moment.</p>
  </div>;
}

/** Numbered plain-text sections of a standing page or policy. */
export function TextSections({ sections, numbered = false }: { sections: { heading: string; paragraphs: string[] }[]; numbered?: boolean }) {
  return <>{sections.length>2 && <nav className="reading-index" aria-label="On this page"><strong>On this page</strong><ul>{sections.map((s,i)=><li key={i}><a href={`#s-${i}`}>{s.heading}</a></li>)}</ul></nav>}<div className="policy-body">
    {sections.map((s, i) => <section key={i} id={`section-${i}`} aria-labelledby={`s-${i}`}>
      <h2 id={`s-${i}`}>{numbered ? `${i + 1}. ` : ""}{s.heading}</h2>
      {s.paragraphs.map((p, j) => <p key={j}>{p}</p>)}
    </section>)}
  </div></>;
}

export function OfficeContact({ heading, office }: { heading: string; office: { name: string; location: string; hours: string } | null }) {
  if (!office) return null;
  return <footer className="notice-office">
    <h2>{heading}</h2>
    <p>{office.name} · {office.location} · {office.hours}</p>
  </footer>;
}
