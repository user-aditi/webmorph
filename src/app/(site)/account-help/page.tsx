import Link from "next/link";
export const metadata = { title: "Student account help" };
export default function AccountHelpPage() {
  return <>
    <header className="page-heading"><div><h1>Student account help</h1></div></header>
    <div className="statement-grid">
      <section className="statement"><h2>Sign in</h2><p>Use your issued student email and password. Self-registration and email password recovery are not available.</p></section>
      <section className="statement"><h2>Student access</h2><p>Login identifies you. An active student membership grants access to your own records. If it is missing or suspended, ask the local project operator to check it. Never send your password.</p></section>
    </div>
    <p className="page-links"><Link className="text-link" href="/login">Back to sign in</Link></p>
  </>;
}
