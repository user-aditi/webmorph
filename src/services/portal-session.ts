// Server-only data access layer for portal pages. Every page calls these checks itself:
// layouts do not re-run on client navigation, so they never gate access.
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { type UniversityRole } from "../contracts/access";
import { HttpError } from "./http";
import { readUniversityAccess } from "./university-access";

/** Current signed-in access, or null when there is no valid session. Deduplicated per request. */
export const getPortalAccess = cache(async () => {
  try { return await readUniversityAccess(await headers()); }
  catch (error) { if (error instanceof HttpError && error.status === 401) return null; throw error; }
});

export async function requireSignedIn(returnPath: string) {
  const access = await getPortalAccess();
  if (!access) redirect("/login?next=" + encodeURIComponent(returnPath));
  return access;
}

/** Requires an active membership of exactly this role; otherwise returns the user to the student access page. */
export async function requirePortalRole(role: UniversityRole,returnPath="/portal/"+role) {
  const access = await requireSignedIn(returnPath);
  if (role !== "student" || !access.active || access.active.role !== role) redirect("/portal?denied=" + role);
  return { ...access, active: access.active };
}

