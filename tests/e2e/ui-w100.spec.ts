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
  await page.mouse.move(0, 0); // a tap on Ask leaves the test pointer over the list, which would highlight an option
  await (await askBox(page)).press("Enter"); // W-102: Enter opens the help centre itself
  await expect(page).toHaveURL(/\/help$/);
});

test("the sign-in page has no demo link at the top, and its moving backdrop never moves the cards (W-102)", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator(".entry-top").getByRole("link", { name: "About this demo" })).toHaveCount(0);
  const form = page.locator(".formcard");
  await expect(form).toBeVisible();
  await page.waitForTimeout(1000); // the card's entrance slide
  const start = await form.boundingBox(), height = await page.evaluate(() => document.documentElement.scrollHeight);
  test.skip(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), "the backdrop is still");
  await expect(page.locator(".bgfx")).toHaveClass(/is-route/, { timeout: 15000 });
  expect(await form.boundingBox()).toEqual(start);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
});

test("Home's notices are a short list, with Service requests as its own card below (W-102)", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student");
  const card = page.locator(".home-notices");
  expect(await card.locator("li").count()).toBeLessThanOrEqual(5);
  const requests = page.getByRole("region", { name: "Service requests" });
  await expect(requests.getByRole("link", { name: /^Bonafide certificate/ })).toHaveAttribute("href", "/portal/student/requests?new=bonafide");
  await expect(card.getByText("Service requests")).toHaveCount(0); // its own card, not part of Notices
  const [n, r] = [await card.boundingBox(), await requests.boundingBox()];
  expect(r!.y).toBeGreaterThan(n!.y + n!.height - 1); // in the space under the notices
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
