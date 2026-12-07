import { notFound } from "next/navigation";
// Any unknown student address shows the portal's own "not found" inside the shell (docs/34 phase 4).
export default function Missing() { notFound(); }
