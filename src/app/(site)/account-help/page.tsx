import Link from "next/link";
export const metadata = {title: "Student account help"};
export default function AccountHelpPage() {
  return <section className="portal-section"><h1>Student account help</h1><div className="card-grid">
    <section className="portal-card"><h2>Sign in</h2><p>Use your issued student email and password. Self-registration and email password recovery are not available.</p><Link className="text-link" href="/login">Sign in</Link></section>
    <section className="portal-card"><h2>Student access</h2><p>Login identifies you. An active student membership grants access to your own records. If your membership is missing or suspended, ask the local project operator to check it. Never send your password.</p></section>
  </div></section>;
}
