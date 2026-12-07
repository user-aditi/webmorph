import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
// Document 32 phase 4 and W-098: Home rearranges itself while typing (an opt-in switch), and the student arranges it.
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);
test.describe.configure({ mode: "serial" }); // both tests change the same account
const order = (page: Page) => page.locator(".home-grid2 > [data-card]").evaluateAll((els) => els.map((e) => e.getAttribute("data-card")));

test("Home rearranges while typing only when the switch is on, and Enter composes on Home", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the setting belongs to the account; one project changes it");
  await signIn(page, "kabir");
  await page.goto("/portal/student");
  const toggle = page.getByRole("switch", { name: "Rearrange Home as I type" });
  const box = page.getByRole("combobox").first();
  const fees = page.locator('.home-card[data-card="fees"]'), today = page.locator('.home-card[data-card="today"]');
  await page.waitForLoadState("networkidle");
  if (await toggle.getAttribute("aria-checked") === "true") await toggle.click(); // a clean start
  await expect(toggle).toHaveAttribute("aria-checked", "false");

  // Off (the default): typing previews in the box only; Home stays as it is.
  await box.fill("how much fee is pending");
  await page.waitForTimeout(400); // the box's live preview has run; Home must not have moved
  await expect(fees).not.toHaveAttribute("data-live", /.+/);

  await box.fill("");
  await box.press("Escape"); // close the suggestion list over the header
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await box.fill("how much fee is pending");
  await expect(fees).toHaveAttribute("data-live", "match");
  await expect(today).toHaveAttribute("data-live", "dim");
  await expect.poll(() => order(page)).toEqual(expect.arrayContaining(["fees"]));
  expect((await order(page))[0]).toBe("fees"); // the card the request needs moves to the front
  await expect(page.locator(".home-board2")).toHaveAttribute("data-live", "");
  await expect(page.getByRole("status").filter({ hasText: "Home rearranged: Fees first" })).toBeAttached();

  // A bare page name rearranges Home too (W-105); Enter would still open the page.
  await box.fill("plan my week");
  await expect(today).toHaveAttribute("data-live", "match");
  await box.fill("fees");
  await expect(fees).toHaveAttribute("data-live", "match");
  await expect(today).toHaveAttribute("data-live", "dim");
  await box.fill("plan my week");
  await expect(today).toHaveAttribute("data-live", "match");
  await expect(fees).toHaveAttribute("data-live", "dim");

  await box.fill("");
  await expect(today).not.toHaveAttribute("data-live", /.+/);
  await expect(page.locator(".home-board2")).not.toHaveAttribute("data-live", /.*/);

  // Remembered across visits; Enter composes the view on Home itself.
  await page.reload();
  await expect(page.getByRole("switch", { name: "Rearrange Home as I type" })).toHaveAttribute("aria-checked", "true");
  await box.fill("how much fee is pending");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/portal\/student\?q=/);

  await page.goto("/portal/student");
  await page.waitForLoadState("networkidle");
  await page.getByRole("switch", { name: "Rearrange Home as I type" }).click(); // leave the account as found
  await expect(page.getByRole("switch", { name: "Rearrange Home as I type" })).toHaveAttribute("aria-checked", "false");
});

test("the student arranges Home: move, pin, hide, a view, and reset, remembered with the account (W-098)", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the arrangement belongs to the account; one project changes it");
  await signIn(page, "kabir");
  await page.goto("/portal/student");
  await page.waitForLoadState("networkidle");
  const customize = page.getByRole("button", { name: "Customize" });
  await expect(async () => { await customize.click(); await expect(page.getByRole("group", { name: "Arrange Home" })).toBeVisible({ timeout: 1000 }); }).toPass();
  const arrange = page.getByRole("group", { name: "Arrange Home" });
  await arrange.getByRole("button", { name: "Reset Home" }).click(); // a clean start
  await expect.poll(async () => (await order(page)).slice(0, 2)).toEqual(["attendance", "exam"]);

  await page.getByRole("button", { name: "Move Next exam up" }).click();
  await expect.poll(async () => (await order(page)).slice(0, 2)).toEqual(["exam", "attendance"]);
  await page.getByRole("button", { name: "Pin Notices" }).click();
  await expect.poll(async () => (await order(page))[0]).toBe("notices");
  await expect(page.locator('.home-card[data-card="notices"]')).toHaveAttribute("data-pinned", "");
  await page.getByRole("button", { name: "Hide CGPA" }).click();
  await expect(page.locator('.home-card[data-card="cgpa"]')).toHaveCount(0);
  await expect(arrange.getByRole("button", { name: "Show CGPA" })).toBeVisible();
  await arrange.getByRole("group", { name: "View" }).getByRole("button", { name: "Focus" }).click();
  await expect(page.locator(".home-board2")).toHaveAttribute("data-view", "list");

  // Saved with the account: the server renders the same arrangement on the next visit.
  await expect.poll(async () => { await page.reload(); return page.locator(".home-board2").getAttribute("data-view"); }, { timeout: 15000 }).toBe("list");
  expect((await order(page)).slice(0, 2)).toEqual(["notices", "exam"]);
  await expect(page.locator('.home-card[data-card="cgpa"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Customize" }).click();
  await page.getByRole("group", { name: "Arrange Home" }).getByRole("button", { name: "Reset Home" }).click();
  await expect(page.locator(".home-board2")).toHaveAttribute("data-view", "mosaic");
  await expect.poll(async () => (await order(page)).slice(0, 2)).toEqual(["attendance", "exam"]);
  await expect(page.locator('.home-card[data-card="cgpa"]')).toHaveCount(1);
});
