import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
// W-098: the top box as the main character, the background dot field and the one-table Attendance page.
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);

test("the top box types example requests until it is used, and Reduce motion keeps it still", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the bar's box is on wide pages; phones open a sheet");
  await signIn(page, "ananya");
  await page.goto("/portal/student/fees");
  const ghost = page.locator(".command-ghost");
  await expect(ghost).toBeVisible();
  await expect(ghost).toHaveAttribute("aria-hidden", "true");
  await expect.poll(async () => (await ghost.textContent())?.replace(/\s+/g, " ").trim(), { timeout: 10000 }).toMatch(/^Try \S+/);
  await page.getByRole("combobox").first().click();
  await expect(ghost).toBeHidden(); // focused: the ordinary placeholder is back
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(ghost).toBeHidden();
});

test("a faint dot field sits behind every portal page, hidden from assistive technology", async ({ page }) => {
  await signIn(page, "ananya");
  await page.goto("/portal/student/timetable");
  const field = page.locator("canvas.dot-field");
  await expect(field).toHaveAttribute("aria-hidden", "true");
  await expect(field).toHaveAttribute("data-ready", "");
  expect(await field.evaluate((el) => getComputedStyle(el).pointerEvents + " " + getComputedStyle(el).position)).toBe("none fixed");
});

test("Attendance shows one table, lowest first, without the chart above it", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student/attendance");
  await expect(page.locator("figure.risk-chart")).toHaveCount(0);
  const table = page.locator("table.attendance-table");
  await expect(table).toBeVisible();
  const values = (await table.locator("tbody .pct-cell b").allInnerTexts()).map((t) => parseFloat(t)).filter((n) => !Number.isNaN(n));
  expect(values).toEqual([...values].sort((a, b) => a - b));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
