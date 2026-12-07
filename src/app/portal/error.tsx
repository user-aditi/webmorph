"use client";
import { ErrorScreen } from "../../components/shell/system-screen";

export default function PortalError({ retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen title="Your workspace could not be loaded" text="The service is unavailable right now. No missing records have been replaced with zero counts." retry={retry}/>;
}
