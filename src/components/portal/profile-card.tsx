import { roleLabels } from "../../contracts/access";
import type { UniversityAccess } from "../../services/university-access";

type Membership = UniversityAccess["memberships"][number];
const formatDate = (value: Date) => value.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function ProfileCard({ name, membership, term,heading }: { name: string; membership: Membership; term: { name: string; startsOn: Date; endsOn: Date } | null;heading?:string }) {
  const profile = membership.profile;
  const rows: [string, string | null | undefined][] = [
    ...(heading ? [["Name",name] as [string,string]]:[]),
    ["Role", roleLabels[membership.role]],
    [membership.role === "student" ? "Roll number" : "Staff number", profile?.universityNumber],
    ["Title", profile?.title],
    ["Programme", profile?.cohort?.programme.name],
    ["Intake", profile?.cohort?.name],
    ["Department", profile?.department?.name],
  ];
  return <section className="portal-card profile-card" aria-labelledby="profile-title">
    <h2 id="profile-title">{heading ?? name}</h2>
    <dl className="profile-list">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {term && <p className="account-note">Current term: <strong>{term.name}</strong> ({formatDate(term.startsOn)} – {formatDate(term.endsOn)})</p>}
  </section>;
}
