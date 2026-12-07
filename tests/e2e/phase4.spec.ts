import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
// Document 32 phase 4: Home rearranges itself while typing, as an opt-in setting (C2, E-115).
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);

test("Home rearranges while typing only when the student turns it on, and Enter still opens the workspace", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the setting belongs to the account; one project changes it");
  await signIn(page, "kabir");
  await page.goto("/portal/student");
  const toggle = page.getByRole("button", { name: "Rearrange Home while I type" });
  const box = page.getByRole("combobox").first();
  const fees = page.locator('.home-widget[data-widget="fees"]'), today = page.locator('.home-widget[data-widget="today"]');
  await page.waitForLoadState("networkidle");
  if (await toggle.getAttribute("aria-pressed") === "true") await toggle.click(); // a clean start
  await expect(toggle).toHaveAttribute("aria-pressed", "false");

  // Off (the default): typing previews in the box only; Home stays as it is.
  await box.fill("how much fee is pending");
  await page.waitForTimeout(400); // the box's live preview has run; Home must not have moved
  await expect(fees).not.toHaveAttribute("data-live", /.+/);

  await box.fill("");
  await box.press("Escape"); // close the suggestion list over the header
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await box.fill("how much fee is pending");
  await expect(fees).toHaveAttribute("data-live", "match");
  await expect(today).toHaveAttribute("data-live", "dim");
  await expect(page.locator(".home")).toHaveClass(/is-rearranging/);
  await expect(page.getByRole("status").filter({ hasText: "Home rearranged: Fees first" })).toBeAttached();

  await box.fill("plan my week");
  await expect(today).toHaveAttribute("data-live", "match");
  await expect(fees).toHaveAttribute("data-live", "dim");

  await box.fill("");
  await expect(today).not.toHaveAttribute("data-live", /.+/);
  await expect(page.locator(".home")).not.toHaveClass(/is-rearranging/);

  // Remembered across visits; Enter still composes in the workspace.
  await page.reload();
  await expect(page.getByRole("button", { name: "Rearrange Home while I type" })).toHaveAttribute("aria-pressed", "true");
  await box.fill("how much fee is pending");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/portal\/student\/morph\?q=/);

  await page.goto("/portal/student");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Rearrange Home while I type" }).click(); // leave the account as found
  await expect(page.getByRole("button", { name: "Rearrange Home while I type" })).toHaveAttribute("aria-pressed", "false");
});
