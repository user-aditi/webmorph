import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { askBox, enterAs } from "./shell";
// Document 32 phase 5: a demo that holds up (P-099, P-100, F3, G2).
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);
const morph = (q: string) => "/portal/student?q=" + encodeURIComponent(q);

test("a phone's first visit is served as the deck, before anything is measured", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "the phone's own user agent");
  await page.context().clearCookies();
  await signIn(page, "ananya");
  // The server's HTML, before any script has run or set the device cookie (P-100).
  const html = await (await page.request.get(morph("can I skip tomorrow"))).text();
  expect(html).toContain('data-mode="deck"');
  expect(html).not.toContain('data-mode="grid"');
});

test("a view that becomes the task never moves: the task pill floats over it", async ({ page }) => {
  await signIn(page, "ananya");
  await page.goto(morph("plan my week"));
  const main = page.locator("main#main");
  const top = (await main.boundingBox())!.y;
  await expect(page.locator(".task-pill")).toBeVisible();
  expect(await page.locator(".task-dock").evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
  expect((await main.boundingBox())!.y).toBe(top); // nothing in the flow makes room for the pill (docs/34, E-119)
});

test("the evaluation page shows the AI layer's live counts, and nothing about who asked what", async ({ page }) => {
  await signIn(page, "ananya");
  await page.goto(morph("which exams are coming up"));
  await page.goto("/portal/student/morph/evaluation");
  // Phones show one part of the report at a time (docs/34 phase 3).
  const show = (part: string) => expect(async () => { const tab = page.getByRole("group", { name: "Show on this page" }).getByRole("button", { name: part }); if (await tab.isVisible()) await tab.click(); await expect(page.locator(`[data-panel="${part.toLowerCase()}"]`).first()).toBeVisible({ timeout: 1000 }); }).toPass();
  await show("Live");
  const panel = page.locator("[data-ops]");
  await expect(panel.getByRole("heading", { name: /The AI layer on this server/ })).toBeVisible();
  const requests = Number(await panel.locator("dt", { hasText: "Requests interpreted" }).locator("xpath=following-sibling::dd").textContent());
  expect(requests).toBeGreaterThan(0);
  await expect(panel.locator(".ops-breaker")).toContainText("Off: no AI key"); // the browser tests run with the AI off
  await expect(panel).not.toContainText("which exams are coming up");
  // The learning chart (document 32 A3): both simulated scenarios, three lines each, labelled as simulated.
  await show("Learning");
  const learning = page.locator("[data-learning]");
  await expect(learning).toContainText("simulated students");
  await expect(learning.locator("figure.learning-chart")).toHaveCount(2);
  await expect(learning.locator("path.lc-line")).toHaveCount(6);
  await expect(learning.locator("path.lc-shipped")).toHaveCount(2);
});

test("two judges who click the same example student each get a private copy", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "one pair of copies is enough");
  test.setTimeout(60_000); // several sign-ins; the full run shares the server with six workers
  const judge = async () => {
    const context = await browser.newContext(), page = await context.newPage();
    await page.goto("/login");
    await expect(page.getByText("Each student opens your own private copy.")).toBeVisible();
    await enterAs(page, "Aarav");
    await expect(page).toHaveURL(/\/portal\/student/);
    const session = await (await page.request.get("/api/auth/get-session")).json();
    return { context, page, user: session.user as { id: string; name: string; email: string } };
  };
  const a = await judge(), b = await judge();
  expect(a.user.name).toBe("Aarav Sharma");
  expect(b.user.name).toBe("Aarav Sharma");
  expect(a.user.id).not.toBe(b.user.id); // two accounts, not one shared account
  expect(a.user.email).toMatch(/^copy-[0-9a-f]+@visitor\.invalid$/);

  // The copy has Aarav's story: the same attendance shortfall.
  await a.page.goto(morph("can I skip tomorrow"));
  await expect(a.page.locator("section[data-step=standing]")).toBeVisible();

  // What one judge saves, the other never sees.
  await a.page.goto(morph("plan my week"));
  await a.page.getByRole("button", { name: "Save view" }).click();
  await a.page.getByLabel("Name this view").fill("Judge A's week");
  await a.page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(a.page.getByRole("status").filter({ hasText: "Saved as “Judge A's week”" })).toBeVisible();
  await a.page.goto("/portal/student");
  await expect(a.page.getByRole("region", { name: "Your saved views" })).toContainText("Judge A's week");
  await b.page.goto("/portal/student");
  await expect(b.page.locator("main")).not.toContainText("Judge A's week");
  await a.context.close(); await b.context.close();
});

test("a saved view opens at the step reached, from Home and from the search box on any page", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one account's saved views");
  test.setTimeout(60_000); // several sign-ins; the full run shares the server with six workers
  // A private copy of Kabir: other tests sign in as Kabir and open the same view, which would move this account's step reached.
  await page.goto("/login");
  await enterAs(page, "Kabir");
  await expect(page).toHaveURL(/\/portal\/student/);
  await page.goto(morph("plan my week"));
  await page.getByRole("button", { name: "Save view" }).click();
  await page.getByLabel("Name this view").fill("Kabir's week");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved as “Kabir's week”" })).toBeVisible();
  // Open it from Home, move on one step with the header's Next, and leave.
  await page.goto("/portal/student");
  await page.getByRole("region", { name: "Your saved views" }).getByRole("link", { name: /Kabir's week/ }).click();
  const strip = page.getByRole("navigation", { name: "Current task" });
  await expect(strip).toContainText("Step 1 of");
  await expect(page.locator("section.step .skeleton")).toHaveCount(0);
  await strip.getByRole("link", { name: /^Next:/ }).click();
  await expect(strip).toContainText("Step 2 of");
  const at = 2;
  const reached = (await strip.locator(".task-step b").textContent())!;
  await page.waitForTimeout(1200); // the step reached is saved after a short pause
  // A new tab, as on another device: no tab memory, only the account's.
  const other = await page.context().newPage();
  await other.goto("/portal/student");
  const link = other.getByRole("region", { name: "Your saved views" }).getByRole("link", { name: /Kabir's week/ });
  await expect(link).toHaveAttribute("href", /#step-/);
  await link.click();
  await expect(other.getByRole("navigation", { name: "Current task" })).toContainText(`Step ${at} of`);
  await expect(other.getByRole("navigation", { name: "Current task" }).locator(".task-step b")).toHaveText(reached);
  // The search box lists it on any page.
  await other.goto("/portal/student/attendance");
  const box = await askBox(other);
  await expect(async () => { await box.click(); await expect(other.locator(".command-pop")).toContainText("Kabir's week", { timeout: 1000 }); }).toPass();
  await expect(other.getByRole("option", { name: /Kabir's week/ })).toContainText("where you left it");
  // Clean up (the copy is removed with the other visitor copies).
  await other.goto("/portal/student");
  await other.getByRole("region", { name: "Your saved views" }).getByRole("button", { name: "Delete Kabir's week" }).click();
  await expect(other.getByRole("region", { name: "Your saved views" })).toHaveCount(0);
});
