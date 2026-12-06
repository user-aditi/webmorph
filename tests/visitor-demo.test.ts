import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("../src/services/env", () => ({ getServerEnv: () => ({}) }));
vi.mock("better-auth", () => ({ betterAuth: () => ({ handler: vi.fn() }) }));
vi.mock("../src/services/database", () => ({ getDatabase: () => ({}) }));
import { aiQuotaWindows } from "../src/services/ai-quota";
import { clientIp } from "../src/services/auth-ip";
import { limitFromEnv } from "../src/services/rate-windows";
import { storyKeys, visitorSignUpEnabled } from "../src/services/visitor-accounts";
import { POST } from "../src/app/api/demo-sign-up/route";

afterEach(() => vi.unstubAllEnvs());
const now = Date.UTC(2026, 11, 6, 10, 30);

describe("per-visitor AI caps", () => {
  it("limits each account per minute and per day, with defaults 5 and 40", () => {
    const w = aiQuotaWindows("user-1", null, now);
    expect(w.map((x) => x.limit)).toEqual([5, 40]);
    expect(w[0].window).toBe(BigInt(Date.UTC(2026, 11, 6, 10, 30)));
    expect(w[1].window).toBe(BigInt(Date.UTC(2026, 11, 6)));
  });
  it("adds per-address caps only when the client address is known", () => {
    const w = aiQuotaWindows("user-1", "203.0.113.9", now);
    expect(w.map((x) => x.limit)).toEqual([5, 40, 10, 80]);
  });
  it("never stores the user id or address in clear", () => {
    for (const w of aiQuotaWindows("user-1", "203.0.113.9", now)) { expect(w.key).not.toContain("user-1"); expect(w.key).not.toContain("203.0.113.9"); }
  });
  it("reads limits from the environment and ignores invalid values", () => {
    vi.stubEnv("AI_PER_ACCOUNT_DAY", "12");
    vi.stubEnv("AI_PER_ACCOUNT_MINUTE", "0");
    expect(aiQuotaWindows("u", null, now).map((x) => x.limit)).toEqual([5, 12]);
    vi.stubEnv("X_LIMIT", "abc");
    expect(limitFromEnv("X_LIMIT", 7, 10)).toBe(7);
  });
  it("separates accounts", () => {
    expect(aiQuotaWindows("a", null, now)[0].key).not.toBe(aiQuotaWindows("b", null, now)[0].key);
  });
});

describe("client address", () => {
  it("is read only from the configured trusted header, first forwarded entry", () => {
    const h = new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" });
    expect(clientIp(h, undefined)).toBeNull();
    expect(clientIp(h, "x-forwarded-for")).toBe("203.0.113.9");
    expect(clientIp(new Headers(), "x-forwarded-for")).toBeNull();
  });
});

describe("visitor sign-up", () => {
  it("offers the three example situations", () => expect(storyKeys).toEqual(["aarav", "ananya", "kabir"]));
  it("is off unless DEMO_SIGNUP=true, and only on a loopback origin, never on a hosted demo", () => {
    vi.stubEnv("AUTH_BASE_URL", "http://127.0.0.1:3000");
    expect(visitorSignUpEnabled()).toBe(false);
    vi.stubEnv("DEMO_SIGNUP", "true");
    expect(visitorSignUpEnabled()).toBe(true);
    vi.stubEnv("AUTH_BASE_URL", "https://demo.example.org");
    expect(visitorSignUpEnabled()).toBe(false);
    vi.stubEnv("DEMO_HOST", "true");
    expect(visitorSignUpEnabled()).toBe(false);
  });
  it("answers 404 when off, and refuses another origin and unknown stories when on", async () => {
    vi.stubEnv("AUTH_BASE_URL", "http://127.0.0.1:3000");
    const req = (origin: string, body: unknown) => new Request("http://127.0.0.1:3000/api/demo-sign-up", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });
    const good = { name: "Test Visitor", email: "visitor@example.org", password: "a-long-password-1", story: "aarav" };
    expect((await POST(req("http://127.0.0.1:3000", good))).status).toBe(404);
    vi.stubEnv("DEMO_SIGNUP", "true");
    expect((await POST(req("https://evil.example", good))).status).toBe(403);
    expect((await POST(req("http://127.0.0.1:3000", { ...good, story: "meera" }))).status).toBe(400);
    expect((await POST(req("http://127.0.0.1:3000", { ...good, password: "short" }))).status).toBe(400);
    expect((await POST(req("http://127.0.0.1:3000", { ...good, email: "aarav.sharma@example.invalid" }))).status).toBe(409);
  });
});
