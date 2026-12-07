import { viewSettings } from "./shell";
import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
// Document 32 phase 3: announced layouts (C3), proactive Home (D2), phone glances (C1), saved views (D1), actions inside steps (D3).
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);
const morph = (q: string) => "/portal/student?q=" + encodeURIComponent(q);

test("each composed layout is announced to screen readers in one sentence", async ({ page }) => {
  await signIn(page, "aarav");
  const live = page.locator("#layout-announcement");
  await page.goto(morph("plan my week"));
  await expect(live).toHaveAttribute("aria-live", "polite");
  await expect(live).toHaveText(/^Layout changed for .+: \d steps, .+ first(, most urgent first)?\.$/);
  const first = await live.textContent();
  await page.goto(morph("how much fee is pending"));
  await expect(live).toHaveText(/^Layout changed for .+: \d steps?, .+ first/);
  expect(await live.textContent()).not.toBe(first);
});

test("Home leads with what needs attention, opens its plan, and Not now hides it", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "dismissing is shared by the student's account; one project tests it");
  let found: string | null = null;
  for (const student of ["aarav", "ananya", "kabir"]) {
    await page.context().clearCookies();
    await signIn(page, student);
    await page.goto("/portal/student");
    if (await page.locator("[data-attention]").count()) { found = student; break; }
  }
  expect(found, "one example student has records past an attention threshold").not.toBeNull();
  // Home's own at-a-glance figures stay visible (P-101: a phone-glance style once hid them); W-099 made them cards.
  await expect(page.locator("a.home-tile")).toHaveCount(4);
  await expect(page.locator("a.home-tile").first()).toBeVisible();
  const attention = page.locator("[data-attention]");
  await expect(attention.getByRole("heading", { level: 2 })).not.toBeEmpty();
  await expect(attention).toContainText(/Opens a \d-step plan: /);
  const key = await attention.getAttribute("data-attention");
  await attention.getByRole("link").click();
  await expect(page).toHaveURL(/\/portal\/student\?q=/);
  await expect(page.locator("section.step[data-step]").first()).toBeVisible();
  await page.goto("/portal/student");
  await page.locator(`[data-attention="${key}"]`).getByRole("button", { name: "Not now" }).click();
  await expect(page.locator(`[data-attention="${key}"]`)).toHaveCount(0);
  await page.reload();
  await expect(page.locator(`[data-attention="${key}"]`)).toHaveCount(0);
});

test("a phone gets a glance of each step, with the full step under More; wide screens get the full step", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "sets its own viewport sizes");
  await signIn(page, "aarav");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(morph("can I skip tomorrow"));
  await expect(page.locator(".step-deck")).toHaveAttribute("data-mode", "deck");
  const first = page.locator("section.step[data-step]").first();
  const glance = first.locator(".step-glance");
  await expect(glance).toBeVisible();
  await expect(glance.locator(".step-glance-figure")).not.toBeEmpty();
  await expect(glance.locator(".step-glance-actions a")).toHaveCount(1);
  await expect(first.locator(".step-full")).toBeHidden();
  await glance.getByRole("button", { name: "More" }).click();
  await expect(first.locator(".step-full")).toBeVisible();
  await expect(glance.getByRole("button", { name: "Less" })).toHaveAttribute("aria-expanded", "true");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator(".step-deck")).toHaveAttribute("data-mode", "grid");
  await expect(page.locator("section.step .step-glance").first()).toBeHidden();
  await expect(page.locator("section.step .step-full").first()).toBeVisible();
});

test("a saved view is kept with the account: open, rename, delete, and other students never see it", async ({ page }, info) => {
  test.setTimeout(60_000); // three sign-ins and two composed views
  // Ananya saves; Kabir checks he can't see it (Kabir's own task card is used by another test, so he only looks).
  await signIn(page, "ananya");
  const name = `Week ${info.project.name}`, renamed = `Exam week ${info.project.name}`;
  await page.goto(morph("plan my week"));
  const title = await page.getByRole("heading", { level: 1 }).textContent();
  await viewSettings(page);
  await page.getByRole("button", { name: "Save view" }).click();
  await page.getByLabel("Name this view").fill(name);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: `Saved as “${name}”` })).toBeVisible();

  await page.goto("/portal/student");
  const saved = page.getByRole("region", { name: "Your saved views" });
  await saved.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page).toHaveURL(/student?\?q=plan\+my\+week&s=/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title!);

  await page.goto("/portal/student");
  await saved.getByRole("button", { name: `Rename ${name}` }).click();
  await saved.getByLabel(`New name for ${name}`).fill(renamed);
  await saved.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(saved.getByRole("link", { name: new RegExp(renamed) })).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, "kabir");
  await page.goto("/portal/student");
  await expect(page.getByText(renamed)).toHaveCount(0);

  await page.context().clearCookies();
  await signIn(page, "ananya");
  await page.goto("/portal/student");
  await saved.getByRole("button", { name: `Delete ${renamed}` }).click();
  await expect(page.getByText(renamed)).toHaveCount(0);
});

test("steps finish the job: calendar export, a skip slider and a printable fee statement", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "server and desktop controls; the phone layout is covered above");
  test.setTimeout(90000);
  expect([401, 403]).toContain((await page.request.get("/api/student-calendar")).status());
  await signIn(page, "aarav");
  const ics = await page.request.get("/api/student-calendar");
  expect(ics.status()).toBe(200);
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  expect(ics.headers()["cache-control"]).toContain("no-store");
  const body = await ics.text();
  expect(body.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  expect(body).toContain("BEGIN:VEVENT");

  await page.goto(morph("plan my week"));
  await expect(page.locator('a[href="/api/student-calendar"]')).toBeVisible();

  await page.goto(morph("can I skip tomorrow"));
  const slider = page.locator("section[data-step=recovery] .skip-slider input[type=range]");
  // Moved by keyboard until the page is interactive. fill() is not used: a fill before hydration leaves the DOM
  // at "2", and refilling the same value afterwards is not a change React reports (P-102).
  await expect(async () => { await slider.focus(); await slider.press("Home"); await slider.press("ArrowRight"); await slider.press("ArrowRight"); await expect(page.locator("section[data-step=recovery]")).toContainText("What if I skip 2 of the", { timeout: 1000 }); }).toPass({ timeout: 30000 });
  await expect(page.locator("section[data-step=recovery]")).toContainText(/missing 2|but only \d+ remain/);

  await page.goto("/portal/student/fees");
  await expect(page.getByRole("button", { name: "Print statement" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".statement-head")).toBeVisible();
  await expect(page.getByRole("button", { name: "Print statement" })).toBeHidden();
});
