"use client";
import { ErrorScreen } from "../../components/shell/system-screen";

export default function SiteError({ retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen title="This page could not be loaded" text="The university catalogue did not respond. No partial or outdated information is shown." retry={retry}/>;
}
