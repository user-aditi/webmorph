import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import { askBox } from "./shell";

const origin = "http://127.0.0.1:3100";
// Each audit loads many pages; one at a time per device keeps the shared test server responsive for the other suites.
test.describe.configure({ mode: "serial", retries: 0 });
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);

const pages = [
  "/portal/student", "/portal/student/subjects", "/portal/student/timetable", "/portal/student/attendance",
  "/portal/student/exams", "/portal/student/results", "/portal/student/placements", "/portal/student/fees",
  "/portal/student/requests", "/notices", "/portal/student/campus", "/portal/student/planner", "/portal/student/profile", "/portal/student/pyqs", "/portal/student/requests?new=leave",
  "/policies", "/contact", "/calendar", "/library", "/campus", "/help", "/disclosures", "/portal/student/no-such-page",
  "/portal/student?q=" + encodeURIComponent("plan my week"),
  "/portal/student?q=" + encodeURIComponent("can I skip tomorrow"),
  "/portal/student?q=" + encodeURIComponent("what is the attendance policy"),
  "/portal/student/morph/evaluation",
];

/** Serious and critical WCAG 2.2 A/AA violations on one page, as readable lines. */
async function audit(page: Page) {
  // Views animate in (view transitions, live re-rank); contrast is audited on the settled page, not on faded colours.
  // Endless decorative loops (the top box's halo and typing caret, W-099) never settle, so they are left out.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity));
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return result.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

test("the sign-in page has no serious accessibility violations", async ({ page }) => {
  await page.goto("/login");
  expect(await audit(page)).toEqual([]);
});

test("every student page has no serious accessibility violations", async ({ page }, info) => {
  test.setTimeout(300_000);
  if (info.project.name === "desktop") await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, "aarav");
  const found: string[] = [];
  for (const path of pages) {
    await page.goto(path);
    await page.locator("main").waitFor();
    await page.waitForLoadState("load"); // background link prefetches don't change what is audited
    for (const line of await audit(page)) found.push(`${path} → ${line}`);
  }
  expect(found).toEqual([]);
});

test("open popovers, a live preview and the phone sheets have no serious accessibility violations", async ({ page }, info) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student");
  const search = await askBox(page);
  await search.fill("plan my week");
  const found = (await audit(page)).map((l) => "search popover → " + l);
  await page.goto("/portal/student?q=" + encodeURIComponent("plan my week"));
  await page.getByRole("textbox", { name: "Refine this view" }).fill("hide classes and make it compact");
  found.push(...(await audit(page)).map((l) => "live preview → " + l));
  if (info.project.name === "mobile") {
    await page.goto("/portal/student");
    const more = page.getByRole("navigation", { name: "Quick navigation" }).getByRole("button", { name: "More" });
    await expect(async () => { await more.click(); await expect(page.getByRole("dialog", { name: "More" })).toBeVisible({ timeout: 1000 }); }).toPass();
    found.push(...(await audit(page)).map((l) => "More sheet → " + l));
  }
  expect(found).toEqual([]);
});

/** Press Tab until the element has focus; fails if it is not reachable by keyboard. */
async function tabTo(page: Page, target: ReturnType<Page["locator"]>, key: "Tab" | "Shift+Tab" = "Tab", max = 80) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) {
      // Keyboard focus is visible: on the element, or on the field around a text input.
      expect(await target.evaluate((el) => [el, el.matches("input") ? el.closest("form") : null].some((e) => e && (getComputedStyle(e).outlineStyle !== "none" || getComputedStyle(e).boxShadow !== "none")))).toBe(true);
      return;
    }
    await page.keyboard.press(key);
  }
  throw new Error("Not reachable with Tab: " + target.toString());
}

test("a whole request can be done with the keyboard alone", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "phones have no hardware keyboard");
  test.setTimeout(90_000);
  await signIn(page, "aarav");
  await page.goto("/portal/student");
  await page.waitForLoadState("networkidle"); // the shortcut is wired up once the page is interactive
  await page.keyboard.press("/"); // the search shortcut
  await expect(page.getByRole("combobox").first()).toBeFocused();
  await page.keyboard.type("can I skip tomorrow");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/portal\/student\?q=can/);
  const strip = page.getByRole("navigation", { name: "Current task" });
  await expect(strip).toContainText("Step 1 of");

  await tabTo(page, strip.getByRole("link", { name: /^Next: / }));
  await page.keyboard.press("Enter");
  await expect(strip).toContainText("Step 2 of");

  await tabTo(page, page.getByRole("textbox", { name: "Refine this view" }));
  await page.keyboard.type("make it compact"); // a fast burst: no keystroke may be lost to the live preview
  await page.keyboard.press("Enter");
  await expect(page.locator(".morph")).toHaveClass(/density-compact/);

  await tabTo(page, page.getByRole("link", { name: "Back to my dashboard" }), "Shift+Tab"); // just before the Refine box
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/portal\/student$/);
});

/** Click a toggle until it shows the wanted state (a click before the page is interactive does nothing). */
async function press(button: ReturnType<Page["locator"]>, pressed: string) {
  await expect(async () => {
    if ((await button.getAttribute("aria-pressed")) !== pressed) await button.click();
    await expect(button).toHaveAttribute("aria-pressed", pressed, { timeout: 1000 });
  }).toPass({ timeout: 30_000 });
}

test("larger text, high contrast and reduced motion are remembered once asked for", async ({ page, browser }, info) => {
  test.setTimeout(90_000);
  // The profile belongs to the account, so the two device runs (which go in parallel) use different students.
  const student = info.project.name === "desktop" ? "ananya" : "kabir";
  await signIn(page, student);
  const html = page.locator("html");
  await page.goto("/portal/student?q=" + encodeURIComponent("plan my week"));
  await page.getByRole("textbox", { name: "Refine this view" }).fill("larger text and high contrast");
  await page.getByRole("textbox", { name: "Refine this view" }).press("Enter");
  await expect(html).toHaveAttribute("data-text", "large");
  await expect(html).toHaveAttribute("data-contrast", "high");

  // Every other page, and a later visit, start with them.
  await page.goto("/portal/student/fees");
  await expect(html).toHaveAttribute("data-text", "large");
  await expect(html).toHaveAttribute("data-contrast", "high");
  expect(await audit(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // Another browser signed in to the same account picks them up from the account.
  const other = await browser.newContext({ ...(info.project.use as object), baseURL: "http://127.0.0.1:3100" });
  const second = await other.newPage();
  await signIn(second, student);
  await second.goto("/portal/student");
  await expect(second.locator("html")).toHaveAttribute("data-text", "large");
  await other.close();

  // The account menu turns them off (and reduced motion on); the choice survives a reload.
  await page.goto("/portal/student");
  const menu = page.getByRole("group", { name: "Display, remembered for your account" }).first();
  if (info.project.name === "mobile" || !(await menu.isVisible())) await page.locator(".account summary").click();
  for (const [name, on] of [["Larger text", "false"], ["High contrast", "false"], ["Reduce motion", "true"]]) await press(menu.getByRole("button", { name }), on);
  await expect(menu).toHaveAttribute("aria-busy", "false", { timeout: 30_000 }); // saved
  await page.reload();
  await expect(html).not.toHaveAttribute("data-text", /.*/);
  await expect(html).not.toHaveAttribute("data-contrast", /.*/);
  await expect(html).toHaveAttribute("data-motion", "reduce");
  await page.locator(".account summary").click();
  const group = page.getByRole("group", { name: "Display, remembered for your account" }).first();
  const calm = group.getByRole("button", { name: "Reduce motion" });
  await press(calm, "false");
  await expect(group).toHaveAttribute("aria-busy", "false", { timeout: 30_000 }); // saved
  await page.reload();
  await expect(html).not.toHaveAttribute("data-motion", /.*/);
});
