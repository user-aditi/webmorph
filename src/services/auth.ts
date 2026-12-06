import { betterAuth } from "better-auth";
import { trustedIpHeaders } from "./auth-ip";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { getDatabase } from "./database";
import { getServerEnv } from "./env";
const loopback = (hostname: string) => ["127.0.0.1", "localhost", "[::1]"].includes(hostname);

/**
 * A restricted demonstration host (DEMO_HOST=true): a public HTTPS origin where only provisioned example accounts
 * can sign in. Sign-up is refused, so no public accounts exist; email verification and recovery are not needed.
 */
export const isDemoHost = () => process.env.DEMO_HOST === "true";

export function getAuthOrigin() {
  getServerEnv(); // Loads root environment without exposing values.
  const url = new URL(process.env.AUTH_BASE_URL ?? "http://127.0.0.1:3000");
  const allowed = loopback(url.hostname) ? ["http:", "https:"].includes(url.protocol) : isDemoHost() && url.protocol === "https:";
  if (!allowed) throw new Error("Public authentication is disabled until email verification/recovery is configured (or DEMO_HOST=true over HTTPS).");
  return url.origin;
}

/** True only for a loopback auth origin (local development and the browser suite). */
export function isLoopbackOrigin() {
  try { return loopback(new URL(getAuthOrigin()).hostname); } catch { return false; }
}
// Per-minute credential attempts. Default 20; the local browser suite raises it because all
// attempts share one bucket until trusted client IPs are configured (P-020). Bounded to 1–200.
function credentialLimit() {
  const value = Number(process.env.AUTH_CREDENTIAL_LIMIT_PER_MINUTE ?? 20);
  return Number.isInteger(value) && value >= 1 && value <= 200 ? value : 20;
}
function createAuth() {
  const origin = getAuthOrigin();
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Generate AUTH_SECRET using npm run env:setup.");
  return betterAuth({
    appName: "CampusMorph", baseURL: origin, secret,
    database: prismaAdapter(getDatabase(), { provider: "postgresql", transaction: true }),
    trustedOrigins: [origin],
    emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
    session: { expiresIn: 60 * 60 * 24, updateAge: 60 * 60, cookieCache: { enabled: false } },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 100,
      customRules: { "/sign-in/email": { window: 60, max: credentialLimit() }, "/sign-up/email": { window: 60, max: credentialLimit() } } },
    advanced: { useSecureCookies: origin.startsWith("https:"), ipAddress: { ipAddressHeaders: trustedIpHeaders() } },
    logger: { disabled: true },
  });
}
let auth: ReturnType<typeof createAuth> | undefined;
export function getAuth() { return auth ??= createAuth(); }
