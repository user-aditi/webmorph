"use client";
import { useEffect } from "react";
import { Tabs, type TabPanel } from "../ui/tabs";

/**
 * The subject's tabs. A link such as `?tab=assignments#assignment-…` opens that tab and marks the row:
 * client-side navigation does not update `:target`, so the row gets an `is-target` class instead.
 */
export function SubjectTabs({ panels, initial }: { panels: TabPanel[]; initial?: string }) {
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    const row = id ? document.getElementById(id) : null;
    if (!row) return;
    row.classList.add("is-target");
    row.scrollIntoView({ block: "center" });
  }, []);
  return <Tabs panels={panels} label="Subject details" initial={initial}/>;
}
