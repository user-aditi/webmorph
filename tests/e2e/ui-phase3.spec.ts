import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { stepMenu } from "./shell";
// docs/34 phase 3: the composed view (route map, answer card, view dock, step menus), Evaluation as a report, and
// the Attendance, Exams, Results, Fees and Placements pages.
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);
const morph = (q: string) => "/portal/student?q=" + encodeURIComponent(q);

test("a composed view leads with the route map and the answer, with Refine in its own box and the display controls in the dock", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the route map and the dock column are for wide pages");
  await signIn(page, "aarav");
  await page.goto(morph("plan my week"));
  const route = page.getByRole("navigation", { name: "Workflow steps" });
  const stations = route.getByRole("link");
  await expect(stations).toHaveCount(await page.locator("section.step[data-step]").count());
  await expect(stations.first()).toHaveAttribute("aria-current", "step");
  await expect(page.getByRole("region", { name: "Summary from your records" })).toBeVisible();
  const dock = page.getByRole("complementary", { name: "View" });
  for (const name of ["Save view", "Larger text"]) await expect(dock.getByRole("button", { name })).toBeVisible();
  // W-100: Refine is its own card at the top of the right column, above Save view.
  const refineCard = dock.getByRole("region", { name: "Refine this view" });
  await expect(refineCard.getByRole("textbox", { name: "Refine this view" })).toBeVisible();
  expect(await refineCard.evaluate((card) => !!(card.compareDocumentPosition(card.closest("aside")!.querySelector(".dock-panel, .dock-refine")!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await expect(dock.getByRole("link", { name: "Compact" })).toBeVisible();

  // Each step's corner menu holds pin, rank and hide; Escape closes it and returns focus.
  const second = page.locator("section.step").nth(1);
  const name = (await second.locator("h2").innerText()).trim();
  await stepMenu(second, name);
  for (const action of [`Pin ${name}`, `Rank ${name} higher`, `Rank ${name} lower`, `Hide ${name}`]) await expect(second.getByRole("button", { name: action })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(second.getByRole("button", { name: `Hide ${name}` })).toBeHidden();
  await expect(second.getByRole("button", { name: `Options for ${name}` })).toBeFocused();
});

test("on a phone the answer shows one finding first and the view settings open as a sheet", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "phone layout");
  await signIn(page, "aarav");
  await page.goto(morph("plan my week"));
  const answer = page.getByRole("region", { name: "Summary from your records" });
  const lines = answer.getByRole("listitem");
  const more = answer.getByRole("button", { name: /^\d+ more$/ });
  await expect(lines.nth(1)).toBeHidden();
  await expect(async () => { await more.click(); await expect(lines.nth(1)).toBeVisible({ timeout: 1000 }); }).toPass();
  const view = page.getByRole("button", { name: "View", exact: true });
  await expect(async () => { if (await view.getAttribute("aria-expanded") !== "true") await view.click(); await expect(page.getByRole("dialog", { name: "View settings" })).toBeVisible({ timeout: 1000 }); }).toPass();
  await expect(page.getByRole("dialog", { name: "View settings" }).getByRole("button", { name: "Save view" })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog", { name: "View settings" })).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("the evaluation leads with the result and splits into parts on a phone", async ({ page }, info) => {
  await signIn(page, "ananya");
  await page.goto("/portal/student/morph/evaluation");
  await expect(page.getByRole("list", { name: "Objective right, by mode" }).getByRole("listitem")).toHaveCount(3);
  const runs = page.getByRole("region", { name: "Every run" });
  if (info.project.name === "mobile") {
    await expect(runs).toBeHidden();
    const tabs = page.getByRole("group", { name: "Show on this page" });
    await expect(async () => { await tabs.getByRole("button", { name: "Runs" }).click(); await expect(runs).toBeVisible({ timeout: 1000 }); }).toPass();
    await expect(page.getByRole("list", { name: "Objective right, by mode" })).toBeHidden();
  } else await expect(runs).toBeVisible();
});

test("attendance, exams, results, fees and placements lead with what matters", async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, "aarav");
  await page.goto("/portal/student/attendance");
  const chart = page.locator("table.attendance-table"); // W-098: the table alone, lowest first
  await expect(chart).toContainText("Overall");
  const pcts = await chart.locator("tbody .pct-cell b").allInnerTexts();
  const values = pcts.map((t) => parseFloat(t)).filter((n) => !Number.isNaN(n));
  expect(values).toEqual([...values].sort((a, b) => a - b)); // lowest first

  await page.goto("/portal/student/exams");
  await expect(page.locator(".exam-countdown")).toContainText(/days|Today|Tomorrow|Nothing scheduled/);

  await page.goto("/portal/student/results");
  await expect(page.getByRole("img", { name: /^SGPA by semester:/ })).toBeVisible();

  await page.goto("/portal/student/fees");
  const balance = page.getByRole("region", { name: /Balance due|In credit|Nothing due/ });
  await expect(balance).toContainText("₹");
  await expect(balance.getByRole("link", { name: "Explain my dues" })).toBeVisible();

  await page.goto("/portal/student/placements");
  await expect(page.getByRole("region", { name: /of 2 done|Ready to apply/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
