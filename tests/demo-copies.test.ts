import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const calls = { copy: 0, shared: 0, fail: null as null | Error };
vi.mock("../src/services/auth", () => ({
  getAuthOrigin: () => "http://127.0.0.1:3000", isLoopbackOrigin: () => true, isDemoHost: () => false,
  getAuth: () => ({ api: { signInEmail: async () => { calls.shared++; return new Response("{}", { status: 200, headers: { "set-cookie": "shared=1" } }); } } }),
}));
vi.mock("../src/services/visitor-accounts", () => {
  class VisitorError extends Error { constructor(public code: string, public status: number) { super(code); } }
  return {
    VisitorError,
    createVisitor: async (input: { email: string; password: string; name: string }) => {
      calls.copy++;
      if (calls.fail) throw calls.fail;
      expect(input.email).toMatch(/^copy-[0-9a-f]{18}@visitor\.invalid$/);
      expect(input.password.length).toBeGreaterThanOrEqual(30);
      return new Response(null, { headers: { "set-cookie": "copy=1; HttpOnly" } });
    },
  };
});
vi.mock("../src/services/demo-sign-in", async (orig) => ({ ...(await orig<typeof import("../src/services/demo-sign-in")>()), demoSignInEnabled: () => true, demoCredentials: () => ({ email: "aarav@example.invalid", password: "x" }) }));
import { POST } from "../src/app/api/demo-sign-in/route";
import { VisitorError } from "../src/services/visitor-accounts";

const click = (key = "aarav") => POST(new Request("http://127.0.0.1:3000/api/demo-sign-in", { method: "POST", headers: { origin: "http://127.0.0.1:3000", "content-type": "application/json" }, body: JSON.stringify({ key }) }));
beforeEach(() => { calls.copy = 0; calls.shared = 0; calls.fail = null; });
afterEach(() => vi.unstubAllEnvs());

describe("one-click example students as private copies (G2)", () => {
  it("is off unless DEMO_PRIVATE_COPIES=true: the shared account signs in", async () => {
    const r = await click();
    expect(r.status).toBe(200);
    expect(calls).toMatchObject({ copy: 0, shared: 1 });
  });
  it("when on, each click makes a copy and returns only its session cookie", async () => {
    vi.stubEnv("DEMO_PRIVATE_COPIES", "true");
    const r = await click();
    expect(await r.json()).toEqual({ ok: true, account: "copy" });
    expect(r.headers.get("set-cookie")).toContain("copy=1");
    expect(calls).toMatchObject({ copy: 1, shared: 0 });
  });
  it("at a cap, the shared account signs in instead and says so, so the click never fails", async () => {
    vi.stubEnv("DEMO_PRIVATE_COPIES", "true");
    calls.fail = new VisitorError("TOO_MANY", 429);
    const r = await click();
    expect(r.status).toBe(200);
    expect(r.headers.get("x-demo-account")).toBe("shared");
    expect(calls).toMatchObject({ copy: 1, shared: 1 });
  });
  it("refuses unknown students and other sites", async () => {
    vi.stubEnv("DEMO_PRIVATE_COPIES", "true");
    expect((await click("mallory")).status).toBe(400);
    const other = await POST(new Request("http://127.0.0.1:3000/api/demo-sign-in", { method: "POST", headers: { origin: "https://evil.example" }, body: "{}" }));
    expect(other.status).toBe(403);
    expect(calls.copy).toBe(0);
  });
});
