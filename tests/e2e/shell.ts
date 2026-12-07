import { expect, type Page } from "@playwright/test";

/**
 * The Ask box (docs/34 phase 1). On desktops and tablets it sits in the bar; on phones it lives in a full-screen sheet
 * that the island's Ask button opens, so open that first. Retries until the page has hydrated.
 */
export async function askBox(page: Page) {
  const box = page.getByRole("combobox", { name: "Tell CampusMorph what you want to do" });
  const island = page.getByRole("navigation", { name: "Quick navigation" }).getByRole("button", { name: "Ask" });
  if (await island.isVisible()) await expect(async () => {
    if (await island.getAttribute("aria-expanded") !== "true") await island.click();
    await expect(box).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
  return box;
}

/** Opens a section menu in the bar (desktop) and returns it. */
export async function sectionMenu(page: Page, section: string) {
  const nav = page.getByRole("navigation", { name: "Student navigation" });
  const button = nav.getByRole("button", { name: section });
  await expect(async () => {
    if (await button.getAttribute("aria-expanded") !== "true") await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass({ timeout: 10000 });
  return nav;
}

/** Opens a composed step's corner menu (docs/34 phase 3) and returns the step, whose actions are then visible. */
export async function stepMenu(step: ReturnType<Page["locator"]>, name: string) {
  const button = step.getByRole("button", { name: `Options for ${name}` });
  await expect(async () => {
    if (await button.getAttribute("aria-expanded") !== "true") await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass({ timeout: 10000 });
  return step;
}

/** The composed view's settings (Save view, density, display): a column on desktops, the View sheet under 1024 px. */
export async function viewSettings(page: Page) {
  const toggle = page.locator(".dock-toggle");
  if (await toggle.isVisible()) await expect(async () => {
    if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
    await expect(page.getByRole("button", { name: "Save view" })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
}

/** Signs in as an example student from the sign-in page's cards (W-098): each card has its own "Enter as …". */
export async function enterAs(page: Page, first: string) {
  await page.getByRole("button", { name: `Enter as ${first}` }).click();
}
