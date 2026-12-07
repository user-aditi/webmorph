import { randomBytes } from "node:crypto";
import { clientIp } from "./auth-ip";
import { demoSignInEnabled, demoStudents } from "./demo-sign-in";
import { limitFromEnv } from "./rate-windows";
import { createVisitor, type StoryKey } from "./visitor-accounts";

/**
 * A private copy per visitor for the one-click example students (document 32 G2, decision E-117). With
 * DEMO_PRIVATE_COPIES=true, "Aarav", "Ananya" and "Kabir" no longer sign everyone in to the same three accounts: each
 * click creates an account with a private copy of that student's records (the visitor-account code of E-100) and
 * signs it in. Nobody types anything and no password is shown or kept; the account is removed by the nightly
 * `demo:reset`. Two judges trying "hide notices" at the same time no longer affect each other (P-093).
 *
 * The page stays one click: when a copy cannot be made (too many from one address, the total cap, the database
 * busy), the shared example account signs in instead, as before, and the response says so.
 */
export function privateCopiesEnabled() {
  return demoSignInEnabled() && process.env.DEMO_PRIVATE_COPIES === "true";
}

/** Copies allowed per client address per hour (when a trusted IP header is set). A judge trying all three is 3. */
const perAddressHour = () => limitFromEnv("DEMO_COPIES_PER_IP_HOUR", 10, 100);

export async function signInAsCopy(key: StoryKey, headers: Headers) {
  const student = demoStudents.find((s) => s.key === key)!;
  return createVisitor({
    name: student.name, story: key, headers, ip: clientIp(headers), perHour: perAddressHour(), bucket: "demo-copy",
    // A throwaway address on a reserved domain and a random password that is never stored outside the hash.
    email: `copy-${randomBytes(9).toString("hex")}@visitor.invalid`, password: randomBytes(24).toString("base64url"),
  });
}
