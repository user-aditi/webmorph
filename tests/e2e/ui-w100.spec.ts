import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { askBox } from "./shell";
// W-100: forgiving search with help topics, a plain Notices list, and Home's compact top.
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);

async function typed(page: Page, q: string) {
  // Typed again until the page is interactive: text typed before hydration opens no popover.
  await expect(async () => { const box = await askBox(page); await box.fill(""); await box.fill(q); await expect(page.locator(".command-pop")).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 30000 });
  return page.locator(".command-pop");
}

test("a misspelt page name still goes to the page", async ({ page }) => {
  await signIn(page, "ananya");
  await page.goto("/portal/student/fees");
  await typed(page, "my prfile");
  await (await askBox(page)).press("Enter");
  await expect(page).toHaveURL(/\/portal\/student\/profile$/);
});

test("\"help\" lists every kind of help on offer", async ({ page }) => {
  await signIn(page, "ananya");
  await page.goto("/portal/student/fees");
  const pop = await typed(page, "help");
  for (const name of ["Help centre", "Account help", "Office contacts", "Your faculty"]) await expect(pop.getByRole("option", { name: new RegExp("^" + name) })).toBeVisible();
});

test("Notices is one plain list, with no featured notice above it", async ({ page }) => {
  await page.goto("/notices");
  await expect(page.locator(".notice-featured")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("Home's top is compact: greeting and attention side by side on wide pages, Customize as a pill", async ({ page }, info) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student");
  const top = page.locator(".home-top");
  await expect(top.locator("h1")).toContainText(/Good (morning|afternoon|evening)/);
  const customize = page.getByRole("button", { name: "Customize" });
  await expect(customize).toHaveClass(/home-customize/);
  if (info.project.name !== "desktop") return;
  const box = await top.boundingBox();
  expect(box!.height).toBeLessThan(140);
});
