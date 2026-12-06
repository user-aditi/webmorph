import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("../src/services/env", () => ({ getServerEnv: () => ({}) }));
const handler = vi.hoisted(() => vi.fn(async () => new Response("{}")));
vi.mock("better-auth", () => ({ betterAuth: () => ({ handler }) }));
vi.mock("../src/services/database", () => ({ getDatabase: () => ({}) }));
import { getAuthOrigin, isLoopbackOrigin } from "../src/services/auth";
import { demoCredentials, demoSignInEnabled, parseDemoAccounts } from "../src/services/demo-sign-in";
import { POST } from "../src/app/api/auth/[...all]/route";

afterEach(() => vi.unstubAllEnvs());

describe("authentication origin", () => {
  it("allows loopback origins by default and refuses public ones", () => {
    vi.stubEnv("AUTH_BASE_URL", "http://127.0.0.1:3000");
    expect(getAuthOrigin()).toBe("http://127.0.0.1:3000");
    vi.stubEnv("AUTH_BASE_URL", "https://demo.example.org");
    expect(() => getAuthOrigin()).toThrow(/Public authentication is disabled/);
  });

  it("allows a public origin on a restricted demo host only over HTTPS", () => {
    vi.stubEnv("DEMO_HOST", "true");
    vi.stubEnv("AUTH_BASE_URL", "https://demo.example.org");
    expect(getAuthOrigin()).toBe("https://demo.example.org");
    expect(isLoopbackOrigin()).toBe(false);
    vi.stubEnv("AUTH_BASE_URL", "http://demo.example.org");
    expect(() => getAuthOrigin()).toThrow();
  });

  it("offers one-click example sign-in locally and on a restricted demo host only", () => {
    vi.stubEnv("DEMO_SIGN_IN", "true");
    vi.stubEnv("AUTH_BASE_URL", "http://127.0.0.1:3000");
    expect(demoSignInEnabled()).toBe(true);
    vi.stubEnv("AUTH_BASE_URL", "https://demo.example.org");
    expect(demoSignInEnabled()).toBe(false); // public origin without DEMO_HOST
    vi.stubEnv("DEMO_HOST", "true");
    expect(demoSignInEnabled()).toBe(true);
    vi.stubEnv("AUTH_BASE_URL", "http://demo.example.org");
    expect(demoSignInEnabled()).toBe(false); // demo host without HTTPS
    vi.stubEnv("AUTH_BASE_URL", "https://demo.example.org");
    vi.stubEnv("DEMO_SIGN_IN", "false");
    expect(demoSignInEnabled()).toBe(false);
  });

  it("reads hosted example accounts from DEMO_ACCOUNTS, in file or bare form", () => {
    const account = { email: "aarav@example.org", password: "p".repeat(24) };
    vi.stubEnv("DEMO_ACCOUNTS", JSON.stringify({ version: 1, origin: "https://demo.example.org", accounts: { aarav: account } }));
    expect(demoCredentials("aarav")).toEqual(account);
    expect(demoCredentials("ananya")).toBeNull();
    expect(demoCredentials("someone")).toBeNull();
    expect(parseDemoAccounts(JSON.stringify({ aarav: account }))?.aarav).toEqual(account);
    expect(parseDemoAccounts("not json")).toBeNull();
    vi.stubEnv("DEMO_ACCOUNTS", JSON.stringify({ accounts: { aarav: { email: "a@example.org" } } }));
    expect(demoCredentials("aarav")).toBeNull();
  });
});

describe("sign-up on a demo host", () => {
  const signUp = () => POST(new Request("https://demo.example.org/api/auth/sign-up/email", { method: "POST", headers: { origin: "https://demo.example.org", "content-type": "application/json" }, body: JSON.stringify({ name: "A Person", email: "a@example.org", password: "a-long-password-123" }) }));
  it("is refused, so only provisioned example accounts exist", async () => {
    vi.stubEnv("DEMO_HOST", "true"); vi.stubEnv("AUTH_BASE_URL", "https://demo.example.org"); vi.stubEnv("AUTH_SECRET", "x".repeat(40));
    expect((await signUp()).status).toBe(404);
    expect(handler).not.toHaveBeenCalled();
  });
});
