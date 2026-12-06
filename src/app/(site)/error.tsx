"use client";

export default function SiteError({ retry }: { error: unknown; retry: () => void }) {
  return <div className="site-card" role="alert">
    <h1>This page could not be loaded</h1>
    <p>The university catalogue did not respond. No partial or outdated information is shown.</p>
    <button type="button" className="primary-button" onClick={() => retry()}>Try again</button>
  </div>;
}
