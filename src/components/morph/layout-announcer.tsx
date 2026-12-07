"use client";
import { useEffect, useState } from "react";

/**
 * A polite live region that announces each composed layout (document 32 C3). The text is set just after the view
 * mounts or changes, so screen readers hear it as an update rather than reading it as static page content.
 */
export function LayoutAnnouncer({ message }: { message: string }) {
  const [said, setSaid] = useState("");
  useEffect(() => {
    const clear = setTimeout(() => setSaid(""), 0);
    const say = setTimeout(() => setSaid(message), 250);
    return () => { clearTimeout(clear); clearTimeout(say); };
  }, [message]);
  return <p id="layout-announcement" className="sr-only" role="status" aria-live="polite" aria-atomic="true">{said}</p>;
}
