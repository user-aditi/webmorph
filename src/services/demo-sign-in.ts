import fs from "node:fs";
import path from "node:path";
import { getAuthOrigin, isDemoHost, isLoopbackOrigin } from "./auth";

// One-click sign-in for the three example students (W-054, W-073). Off unless DEMO_SIGN_IN=true. It works on a
// loopback auth origin (local), or on a restricted demo host (DEMO_HOST=true over HTTPS), where sign-up is refused.
// Passwords never reach the browser: locally they come from the ignored credentials file written by
// scripts/provision-local.ts; on a hosted demo from the DEMO_ACCOUNTS server variable holding that file's JSON.
export const demoStudents = [
  { key: "aarav", name: "Aarav Sharma", story: "B.Tech CSE, sem 3 · attendance short in two subjects" },
  { key: "ananya", name: "Ananya Iyer", story: "B.Tech ECE, sem 5 · top results, interviewing" },
  { key: "kabir", name: "Kabir Mehta", story: "BBA, sem 3 · one backlog, fee overdue" },
] as const;

export function demoSignInEnabled() {
  if (process.env.DEMO_SIGN_IN !== "true") return false;
  try { getAuthOrigin(); } catch { return false; } // an origin that may not authenticate at all
  return isLoopbackOrigin() || isDemoHost();
}

type Accounts = Record<string, { email: string; password: string }>;
/** Accepts the credentials file's JSON ({ accounts: {...} }) or the bare accounts map. */
export function parseDemoAccounts(raw: string | undefined): Accounts | null {
  if (!raw?.trim()) return null;
  try {
    const value = JSON.parse(raw) as { accounts?: Accounts } & Accounts;
    const accounts = value.accounts ?? value;
    return accounts && typeof accounts === "object" ? accounts : null;
  } catch { return null; }
}

export function demoCredentials(key: string) {
  if (!demoStudents.some((s) => s.key === key)) return null;
  const hosted = parseDemoAccounts(process.env.DEMO_ACCOUNTS);
  if (hosted) return valid(hosted[key]);
  const file = path.resolve(".local", process.env.WEBMORPH_E2E === "1" ? "e2e-personas.json" : "personas.json");
  try { return valid(parseDemoAccounts(fs.readFileSync(file, "utf8"))?.[key]); }
  catch { return null; }
}
function valid(account: unknown) {
  const a = account as { email?: unknown; password?: unknown } | undefined;
  return typeof a?.email === "string" && typeof a.password === "string" ? { email: a.email, password: a.password } : null;
}
