import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);

test("pages carry a nonce-based Content Security Policy and run without violations", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "the policy does not depend on the device");
  const violations: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text()); });
  const login = await page.goto("/login");
  const policy = login!.headers()["content-security-policy"] ?? "";
  expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).not.toContain("unsafe-eval");
  // A new nonce for every response.
  const again = (await page.request.get("/login")).headers()["content-security-policy"];
  expect(again).not.toBe(policy);

  await signIn(page, "aarav");
  for (const path of ["/portal/student", "/portal/student/attendance", "/portal/student/fees",
    "/portal/student/morph?q=" + encodeURIComponent("can I skip tomorrow"), "/portal/student/morph/evaluation"]) {
    await page.goto(path);
    await page.locator("main").waitFor();
  }
  // The app still works under the policy: a client-side request composes a view.
  await page.getByRole("combobox", { name: "Tell CampusMorph what you want to do" }).fill("plan my week");
  await page.getByRole("combobox", { name: "Tell CampusMorph what you want to do" }).press("Enter");
  await expect(page).toHaveURL(/morph\?q=plan/);
  await expect(page.locator("section.step[data-step]").first()).toBeVisible();

  expect(violations).toEqual([]);
  // Injected markup with an inline handler (the usual XSS shape) does not run.
  await page.evaluate(() => { const d = document.createElement("div"); d.innerHTML = `<img src="data:," onerror="window.__injected = true">`; document.body.append(d); });
  await expect.poll(() => violations.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as unknown as { __injected?: boolean }).__injected)).toBeUndefined();
});

test("repeated wrong passwords lock that account for a while, whatever the address", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "server behaviour, not layout");
  // A made-up address: the limit applies to any email, so it reveals nothing about which accounts exist.
  const email = `nobody-${Date.now()}@example.invalid`;
  const attempt = () => page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: { email, password: "not-the-password-123" } });
  for (let i = 0; i < 5; i++) expect((await attempt()).status()).toBe(401);
  const locked = await attempt();
  expect(locked.status()).toBe(429);
  expect(Number(locked.headers()["retry-after"])).toBeGreaterThan(800);
  // Other accounts are unaffected.
  await signIn(page, "aarav");

  // The login page says how long to wait.
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("University email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("not-the-password-123");
  await page.getByRole("button", { name: /^Sign in$/ }).click();
  await expect(page.locator(".form-error")).toContainText(/Try again in 1[45] minutes/);
});
