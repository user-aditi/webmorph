import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
// docs/34 phase 4: system screens, study pages, requests and campus information.
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);

test("an unknown student address shows the not-found screen inside the portal", async ({ page }) => {
  await signIn(page, "aarav");
  const response = await page.goto("/portal/student/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "This page moved on" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Home", exact: true }).last()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Or say what you were trying to do" })).toBeVisible();
});

test("subjects are cards that open a course with its three figures", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student/subjects");
  const open = page.getByRole("link", { name: /^Open course/ });
  expect(await open.count()).toBeGreaterThan(0);
  await expect(page.getByRole("img", { name: /^Attendance / }).first()).toBeVisible();
  await open.first().click();
  for (const label of ["Attendance", "Marks so far", "Next deadline"]) await expect(page.locator(".course-figures dt", { hasText: label })).toBeVisible();
});

test("a service request opens in a side sheet that Escape closes", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student/requests");
  await page.locator(".service-card", { hasText: "Bonafide certificate" }).click();
  const sheet = page.getByRole("dialog", { name: "Bonafide certificate request" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("textbox", { name: "Subject" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/portal\/student\/requests$/);
});

test("policies filter as you type and contact points to who handles what", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/policies");
  const items = page.locator(".policy-item:visible");
  const all = await items.count();
  await expect(async () => { await page.getByRole("searchbox", { name: "Search policies" }).fill("hostel"); expect(await items.count()).toBeLessThan(all); }).toPass();
  await expect(items.first()).toContainText(/hostel/i);
  await page.goto("/contact");
  const finder = page.getByRole("navigation", { name: "Who handles what" });
  await finder.getByRole("link", { name: /Fees and payments/ }).click();
  await expect(page).toHaveURL(/#acc$/);
});

test("on a phone the timetable is a day agenda under day chips", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "phone layout");
  await signIn(page, "aarav");
  await page.goto("/portal/student/timetable");
  await expect(page.getByRole("region", { name: "Weekly class grid" })).toBeHidden();
  const days = page.getByRole("group", { name: "Day" });
  await expect(async () => { await days.getByRole("button", { name: "Tue" }).click(); await expect(page.getByRole("region", { name: "Tuesday" })).toBeVisible({ timeout: 1000 }); }).toPass();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
