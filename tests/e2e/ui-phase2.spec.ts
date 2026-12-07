import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { sectionMenu } from "./shell";
// docs/34 phase 2 and W-098: sign-in cards, the sign-up builder, and Home composing in place.
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);

test("sign-in shows each example student as a card with its own Enter link, no flip (W-098)", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();
  const card = page.getByRole("article", { name: /^Ananya Iyer, example student/ });
  await expect(card.getByRole("button", { name: "Enter as Ananya" })).toBeVisible();
  await expect(page.locator(".face.back")).toHaveCount(0);
});

test("a wrong password says so and keeps the student on the page", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("University email").fill("nobody@student.example");
  await page.getByLabel("Password", { exact: true }).fill("not the right password");
  await expect(async () => { await page.getByRole("button", { name: "Sign in", exact: true }).click(); await expect(page.locator(".entry-form .err")).toContainText("incorrect", { timeout: 2000 }); }).toPass();
  await expect(page).toHaveURL(/\/login/);
});

test("sign-up is a three-step builder with a live ID card", async ({ page }) => {
  const response = await page.goto("/signup");
  test.skip(response?.status() === 404, "visitor sign-up is off on this server");
  const steps = page.getByRole("list", { name: "Steps" });
  await expect(steps.locator('[aria-current="step"]')).toContainText("Pick a situation");
  await page.getByRole("radio", { name: /Kabir/ }).check();
  const card = page.getByRole("complementary", { name: "Your demo student card" });
  await expect(card).toContainText("Kabir’s records");
  await page.getByRole("button", { name: "Next: You" }).click();
  await page.getByLabel("Your name").fill("Test Visitor");
  await expect(card).toContainText("Test Visitor");
  await page.getByLabel("Email").fill("visitor@example.com");
  await page.getByRole("button", { name: "Next: Password" }).click();
  await expect(steps.locator('[aria-current="step"]')).toContainText("Password");
  await page.getByLabel("Password (12 characters or more)").fill("short");
  await expect(page.locator("#pw-strength")).toContainText("Too short");
  await page.getByLabel("Password (12 characters or more)").fill("Correct-Horse-42-Battery");
  await expect(page.locator("#pw-strength")).toHaveText("Strong");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByLabel("Your name")).toHaveValue("Test Visitor"); // going back keeps what was typed
});

test("Home composes requests in place; the evaluation link lives in the account menu, not Today (W-100)", async ({ page }, info) => {
  await signIn(page, "ananya");
  await page.goto("/portal/student/morph?q=" + encodeURIComponent("plan my week")); // old links still land
  await expect(page).toHaveURL(/\/portal\/student\?q=plan/);
  await expect(page.locator("section.step[data-step]").first()).toBeVisible();
  await page.goto("/portal/student");
  await expect(page.locator('.home-card[data-card="objectives"]')).toHaveCount(0); // the Ask Morph card is gone
  await expect(page.getByRole("region", { name: "Continue where you left off" })).toHaveCount(0);
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "How Morph is measured" })).toHaveAttribute("href", "/portal/student/morph/evaluation");
  if (info.project.name !== "desktop") return; // the section menus and account menu are the wide bar's
  const today = await sectionMenu(page, "Today");
  await expect(today.getByRole("link", { name: /How Morph is measured/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  // The account menu holds it, and closes on a click anywhere else.
  const account = page.locator("details.account");
  await account.locator("summary").click();
  await expect(account.getByRole("link", { name: "How Morph is measured" })).toBeVisible();
  await page.locator("h1").click();
  await expect(account).not.toHaveAttribute("open", "");
  await account.locator("summary").click();
  await page.keyboard.press("Escape");
  await expect(account).not.toHaveAttribute("open", "");
});
