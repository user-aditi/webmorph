import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { askBox } from "../e2e/shell";
// The demo script (docs/29-DEMO-SCRIPT.md), step by step, as a judge would see it. Run by playwright.rehearsal.config.ts
// against a server with the AI off and one with Redis unreachable (document 32 G3).
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const steps = (page: Page) => page.locator("section.step[data-step]").evaluateAll((els) => els.map((e) => e.getAttribute("data-step")));
async function signIn(page: Page, key: string, origin: string) {
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);
}
const box = askBox; // opens the Ask sheet first on phones
async function ask(page: Page, q: string) {
  // Typed again until the page is interactive: text typed before hydration opens no preview.
  await expect(async () => { await (await box(page)).fill(""); await (await box(page)).fill(q); await expect(page.locator(".command-pop")).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 30000 });
  await (await box(page)).press("Enter");
  await page.waitForURL((url) => url.pathname === "/portal/student" && url.searchParams.get("q") === q, { waitUntil: "commit" });
  // Home composes in place (W-099): wait for this request's view, not just the address.
  await expect(page.locator(".morph-query q")).toHaveText(q);
  await expect(page.locator("section.step[data-step]").first()).toBeVisible();
  await expect(page.locator("section.step .skeleton")).toHaveCount(0);
}

test("the scripted demo runs from start to finish", async ({ page }, info) => {
  const origin = info.project.use.baseURL!;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${new URL(r.url()).pathname}`); });

  // 0:00 Aarav's Home.
  await signIn(page, "aarav", origin);
  await page.goto("/portal/student");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Good (morning|afternoon|evening)/);
  await expect(page.locator('.home-card[data-card="attendance"]')).toBeVisible();
  // 0:08 Typing previews the objective before Enter; 0:20 Enter composes the workspace.
  await expect(async () => { await (await box(page)).fill(""); await (await box(page)).fill("show my fees"); await expect(page.locator(".command-pop")).toContainText("Fees", { timeout: 1000 }); }).toPass({ timeout: 30000 });
  await (await box(page)).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Fees");
  await expect.poll(() => steps(page)).toEqual(["fee_summary", "fee_ledger"]);
  await page.getByText("Why this layout?").click();
  await expect(page.getByText(/0\.40 × relevance/)).toBeVisible();
  // 0:32 A follow-up in the Refine card (top of the right column) refines the same view.
  const refine = page.getByRole("textbox", { name: "Refine this view" });
  await expect(async () => { await refine.fill("also show my exams"); await expect(page.locator(".viewbar-changes")).toContainText("Exam", { timeout: 1000 }); }).toPass();
  await refine.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Fees \+ Exam preparation/);
  // 0:40 An open-ended plan for Aarav leads with his attendance.
  await ask(page, "plan my week");
  const aarav = await steps(page);
  expect(aarav.length).toBeGreaterThan(2);
  // Aarav's records flag attendance below 75 %, so his plan opens with it (the demo script's line at 0:40).
  expect(aarav[0]).toBe("standing");
  await expect(page.locator("section.step[data-step=standing]")).toContainText("Needs attention");

  // 0:55 Same words for Ananya give a different plan.
  await page.context().clearCookies();
  await signIn(page, "ananya", origin);
  await page.goto("/portal/student");
  await ask(page, "plan my week");
  expect(await steps(page)).not.toEqual(aarav);

  // 1:08 A question gets a quoted answer with its source.
  await ask(page, "what is the attendance policy?");
  await expect(page.locator("section.step[data-step=answer]")).toContainText(/75/);
  await expect(page.locator("section.step[data-step=answer] a").first()).toHaveAttribute("href", /\/(policies|disclosures|portal)/);
  // 1:18 The logo says the AI is off (the Ask popover spells it out); the rules answered everything above.
  await expect(page.locator("[data-ai]").first()).toHaveAttribute("data-ai", "off");
  // 1:25 A single job is one step; a phone gets the deck.
  await ask(page, "I want to upload my resume");
  await expect.poll(() => steps(page)).toEqual(["resume"]);
  await ask(page, "can I skip tomorrow");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".step-deck")).toHaveAttribute("data-mode", "deck");
  await page.setViewportSize({ width: 1440, height: 900 });

  // The evaluation page: accuracy from the results file, and the operations panel either counting or saying why not.
  await page.goto("/portal/student/morph/evaluation");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How well Morph understands");
  if (info.project.name === "redis-down") await expect(page.locator("[data-ops]")).toContainText("Counts need Redis");
  else await expect(page.locator("[data-ops] dl")).toBeVisible();

  expect(errors).toEqual([]);
});
