import Link from "next/link";
import { cookies } from "next/headers";
import { requirePortalRole } from "../../../../services/portal-session";
import { getCurrentTerm } from "../../../../domain/portal-queries";
import { ProfileCard } from "../../../../components/portal/profile-card";
import { Icon } from "../../../../components/ui/icon";
import { readSnapshot } from "../../../../morph/server/snapshot";
import { readDisplay } from "../../../../morph/server/memory";
import { DISPLAY_COOKIE, displayFromCookie } from "../../../../morph/display";
import { DisplayToggles } from "../../../../components/shell/display-settings";
import { RearrangeSwitch } from "../../../../components/student/home-rearrange";
export const metadata = { title: "My profile" };
const rupees = (paise: number) => "₹" + Math.round(Math.abs(paise) / 100).toLocaleString("en-IN");

// The ID card, a live figure for each record page, the recorded details and the display settings together (docs/34 phase 4).
export default async function Profile() {
  const access = await requirePortalRole("student", "/portal/student/profile");
  const [term, snapshot, saved] = await Promise.all([getCurrentTerm(access.active.institutionId), readSnapshot(access.active, access.user.id), readDisplay(access.user.id)]);
  const display = saved ?? displayFromCookie((await cookies()).get(DISPLAY_COOKIE)?.value);
  const p = access.active.profile;
  const initials = access.user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  const { fees, results, placement } = snapshot;
  const tiles = [
    { href: "/portal/student/results", title: "Results", icon: "award", figure: results.gpa == null ? "—" : results.gpa.toFixed(2), note: results.gpa == null ? "CGPA pending" : `CGPA · ${results.credits} credits` },
    { href: "/portal/student/fees", title: "Fees", icon: "wallet", figure: fees.balancePaise > 0 ? rupees(fees.balancePaise) : "₹0", note: fees.balancePaise > 0 ? (fees.overdue ? "Overdue" : "Due") : "Nothing due", tone: fees.overdue ? "risk" : undefined },
    { href: "/portal/student/placements", title: "Placements", icon: "briefcase", figure: `${placement.eligible}/${placement.total}`, note: "companies you are eligible for" },
    { href: "/portal/student/requests", title: "Service requests", icon: "document", figure: "", note: "Certificates, transcripts, leave" },
  ] as const;
  return <>
    <header className="page-heading"><div><p className="eyebrow">Your account</p><h1>Profile</h1></div></header>
    <div className="profile-grid">
      <section className="identity" aria-label="Student identity"><div className="identity-avatar" aria-hidden="true">{initials}</div><div><h2>{access.user.name}</h2><p>{p?.cohort?.programme.name ?? "Student"}{p?.department ? ` · ${p.department.name}` : ""}</p><div className="identity-tags">{p?.universityNumber && <span className="chip">Roll {p.universityNumber}</span>}{p?.cohort && <span className="chip">{p.cohort.name}</span>}{term && <span className="chip">{term.name} · {fmt(term.startsOn)} – {fmt(term.endsOn)}</span>}</div></div></section>
      <ul className="profile-tiles stagger" aria-label="Your records">{tiles.map((t, i) => <li key={t.href} style={{ "--i": i } as React.CSSProperties}>
        <Link className="profile-tile" href={t.href} data-tone={"tone" in t ? t.tone : undefined}><span className="link-card-icon"><Icon name={t.icon}/></span><b>{t.title}</b>{t.figure && <strong>{t.figure}</strong>}<small>{t.note}</small></Link>
      </li>)}</ul>
      <div className="profile-details"><ProfileCard name={access.user.name} membership={access.active} term={null} heading="Recorded details"/></div>
      <section className="profile-display" aria-labelledby="display-title">
        <h2 id="display-title">Display</h2>
        <p>Remembered for your account on every device.</p>
        <DisplayToggles display={display}/>
        <RearrangeSwitch/>
      </section>
    </div>
    <p className="reference-note">Details are read-only here. To correct a record, submit a request to the responsible office.</p>
  </>;
}
