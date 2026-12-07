import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { askBox, sectionMenu, enterAs, stepMenu } from "./shell";
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const signIn = async (page: Page, key: string) =>
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account(key) })).status()).toBe(200);
const steps = (page: Page) => page.locator("section.step[data-step]").evaluateAll((els) => els.map((e) => e.getAttribute("data-step")));

test("portal requires sign-in and removed surfaces stay gone", async ({ page }) => {
  await page.goto("/"); await expect(page).toHaveURL(/\/login\?next=/);
  await page.goto("/portal/student?q=attendance"); await expect(page).toHaveURL(/\/login\?next=/);
  for (const path of ["/about", "/discover", "/portal/faculty", "/portal/admin", "/planner", "/portal/personal", "/portal/student/workspace", "/portal/student/services"])
    expect((await page.request.get(path)).status(), path).toBe(404);
  for (const path of ["/api/morph", "/api/student-intent", "/api/student-focus", "/api/catalog", "/api/services"])
    expect((await page.request.post(path, { headers: { Origin: origin }, data: {} })).status(), path).toBe(404);
});

test("a non-student login cannot reach student data", async ({ page }) => {
  await signIn(page, "meera");
  await page.goto("/portal/student"); await expect(page.getByRole("heading", { name: "Student access needed" })).toBeVisible();
  expect((await page.request.get("/api/tasks")).status()).toBe(403);
});

test("intent morphs the interface into an ordered workflow with sources", async ({ page }, info) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student/subjects");
  const input = await askBox(page);
  await input.fill("can I skip tomorrow's classes?");
  await expect(page.locator(".command-pop")).toContainText(/attendance/i);
  await input.press("Enter");
  await expect(page).toHaveURL(/\/portal\/student\?q=/);
  // Desktop shows the route list; a phone shows the same steps as a one-at-a-time deck.
  if (info.project.name === "mobile") await expect(page.locator(".deck-progress")).toContainText("Step 1 of");
  else await expect(page.getByRole("navigation", { name: "Workflow steps" })).toBeVisible();
  const order = await steps(page);
  expect(order[0]).toBe("standing");
  expect(order).toContain("recovery");
  // Every step links back to the page that owns its records.
  const first = page.locator("section.step").first();
  await expect(first.getByRole("link", { name: /Open Attendance/ })).toHaveAttribute("href", "/portal/student/attendance");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("follow-up refinement keeps the objective and changes presentation", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("prepare me for my exams"));
  const before = await steps(page);
  expect(before[0]).toBe("exam_countdown");
  // Follow-ups use the refine box on the view; the top bar stays free for a new task.
  await expect(page.getByRole("combobox", { name: "Tell CampusMorph what you want to do", includeHidden: true })).toHaveValue(""); // in the closed Ask sheet on phones
  const refine = page.getByRole("textbox", { name: "Refine this view" });
  // Retry the typing until the page has hydrated and the live preview answers.
  await expect(async () => {
    await refine.fill("make it compact and hide tasks");
    await expect(page.locator(".viewbar-changes")).toContainText("Compact", { timeout: 1000 });
  }).toPass();
  await refine.press("Enter");
  await expect(page).toHaveURL(/[?&]v=/);
  await expect.poll(async () => (await steps(page))[0]).toBe("exam_countdown"); // the refined view has streamed in
  expect(await steps(page)).not.toContain("tasks");
});

test("unsupported requests are refused without composing", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("pay my fees now"));
  await expect(page.getByRole("heading", { name: /outside what this workspace can do/ })).toBeVisible();
  await expect(page.locator("section.step")).toHaveCount(0);
});

test("questions get a sourced answer, an honest miss, or the student's own request status", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("what is the attendance policy"));
  expect(await steps(page)).toEqual(["answer"]);
  await expect(page.locator("section.step").first()).toContainText("Attendance policy");
  await page.goto("/portal/student?q=" + encodeURIComponent("who won the cricket world cup final"));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Nothing found for");
  expect(await steps(page)).toEqual([]);
  await expect(page.getByRole("link", { name: /Can I skip tomorrow/ })).toBeVisible();
  await page.goto("/portal/student?q=" + encodeURIComponent("where is my bonafide certificate"));
  expect(await steps(page)).toEqual(["request_status"]);
  await expect(page.locator("section.step").first()).toContainText(/bonafide/i);
});

test("a request from Home opens the workspace; follow-ups refine it and the dashboard is one click away", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student");
  const input = await askBox(page);
  await input.fill("how much fee do I owe");
  await expect(page.locator(".command-pop")).toContainText("Fees");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/portal\/student\?q=/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Fees");
  await expect.poll(() => steps(page)).toEqual(["fee_summary", "fee_ledger"]);
  // There is one format: no Home view switch.
  await expect(page.getByRole("link", { name: "Home view" })).toHaveCount(0);
  // The top bar is cleared after a request; a follow-up refines the same view from the dock.
  await expect(page.getByRole("combobox", { name: "Tell CampusMorph what you want to do", includeHidden: true })).toHaveValue("");
  const refine = page.getByRole("textbox", { name: "Refine this view" });
  await expect(async () => {
    await refine.fill("also show my exams");
    await expect(page.locator(".viewbar-changes")).toContainText("Exam", { timeout: 1000 });
  }).toPass();
  await refine.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Fees \+ Exam preparation/);
  // Leaving a query page never carries old text in the top bar.
  await (await askBox(page)).fill("left over text");
  await page.locator("main").dispatchEvent("pointerdown"); // a click elsewhere closes the top-bar popover, keeping its text
  const close = page.locator(".ask-sheet-head button"); if (await close.isVisible()) await close.click(); // phones: close the Ask sheet
  await page.getByRole("link", { name: /Back to my dashboard/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Good (morning|afternoon|evening)/);
  await expect(page.getByRole("combobox", { name: "Tell CampusMorph what you want to do", includeHidden: true })).toHaveValue("");
  // Old Home request links still work: they forward to the workspace.
  await page.goto("/portal/student?q=" + encodeURIComponent("show my fees"));
  await expect(page).toHaveURL(/\/portal\/student\?q=/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("page names in the search bar navigate without composing", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student/results");
  const input = await askBox(page);
  await input.fill("subjects");
  await expect(page.locator(".command-pop")).toContainText("Go to Subjects");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/portal\/student\/subjects$/);
  // Typed straight into a URL, a bare page name still redirects instead of composing.
  await page.goto("/portal/student?q=home");
  await expect(page).toHaveURL(/\/portal\/student$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Good (morning|afternoon|evening)/);
});

test("a single-action request shows only that step", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("i want to upload my resume"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Update your resume");
  await expect.poll(() => steps(page)).toEqual(["resume"]);
  await expect(page.getByLabel(/Resume file/)).toBeAttached();
  await page.getByRole("link", { name: "Show the full objective" }).click();
  await expect.poll(async () => (await steps(page)).length).toBeGreaterThan(1);
});

test("rank higher and lower change the order and it is remembered", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "arrows on hidden deck steps are a desktop check");
  await signIn(page, "aarav");
  const url = "/portal/student?q=" + encodeURIComponent("plan my week");
  await page.goto(url);
  const before = await steps(page);
  const second = page.locator("section.step").nth(1);
  const name = (await second.locator("h2").innerText()).trim();
  await (await stepMenu(second, name)).getByRole("button", { name: `Rank ${name} higher` }).click();
  await expect.poll(() => steps(page)).toEqual([before[1], before[0], ...before.slice(2)]);
  await page.goto(url);
  expect(await steps(page)).toEqual([before[1], before[0], ...before.slice(2)]);
  await (await stepMenu(page.locator("section.step").first(), name)).getByRole("button", { name: `Rank ${name} lower` }).click();
  await expect.poll(() => steps(page)).toEqual(before);
});

test("the same steps become a deck, two panes or a grid by screen space", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "sets its own viewport sizes");
  await signIn(page, "aarav");
  const url = "/portal/student?q=" + encodeURIComponent("plan my week");
  const visible = () => page.locator("section.step[data-step]").evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).length);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  await expect(page.locator(".step-deck")).toHaveAttribute("data-mode", "deck");
  expect(await visible()).toBe(1);
  await page.getByRole("button", { name: /^Next:/ }).click();
  await expect(page.locator(".deck-progress")).toContainText("Step 2 of");
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.locator(".step-deck")).toHaveAttribute("data-mode", "panes");
  await expect(page.getByRole("navigation", { name: "Steps" })).toBeVisible();
  expect(await visible()).toBe(1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator(".step-deck")).toHaveAttribute("data-mode", "grid");
  expect(await visible()).toBeGreaterThan(2);
  await page.locator("details.why-panel > summary").click();
  await expect(page.locator(".why-panel")).toContainText("Screen space");
  for (const width of [390, 820, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(true); }
});

test("an enrolment question gets a straight yes or no from the student's own subjects", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("operating systems .. do i have this subject?"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/No, Operating Systems isn’t one of your subjects/);
  await expect(page.getByRole("link", { name: /CS2101.*Data Structures and Algorithms/ })).toBeVisible();
  await page.goto("/portal/student?q=" + encodeURIComponent("am I taking data structures"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Yes, Data Structures and Algorithms \(CS2101\)/);
  await expect(page.getByRole("link", { name: "Open CS2101" })).toBeVisible();
});

test("assignments list the questions to solve", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student/subjects");
  await page.getByRole("link", { name: /^Open course/ }).first().click();
  await page.getByRole("tab", { name: /Assignments/ }).click();
  await page.getByText(/View \d+ questions/).first().click();
  await expect(page.locator(".assign-qs ol li").first()).toBeVisible();
});

test("an ambiguous request asks with choices instead of guessing", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("schedule")); // "help" opens the Help page since W-102
  await expect(page.getByRole("heading", { name: "Did you mean" })).toBeVisible();
  const choice = page.locator(".clarify-chips a").first();
  await expect(choice).toBeVisible();
  await choice.click();
  await expect.poll(() => page.locator("section.step").count()).toBeGreaterThan(0);
});

test("the held-out evaluation is published in the app", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student/morph/evaluation");
  await expect(page.getByRole("heading", { level: 1, name: "How well Morph understands" })).toBeVisible();
  const modes = page.getByRole("region", { name: "Accuracy by mode" });
  await expect(modes.getByRole("cell", { name: /Rules only/ })).toBeVisible();
  await expect(modes).toContainText(/95 % range \d+–\d+%/);
  // Every run is kept, so the model's run-to-run variation is visible.
  await expect(page.getByRole("region", { name: "Every run", includeHidden: true }).getByRole("listitem", { includeHidden: true })).not.toHaveCount(0);
});

test("a class question about a weekday is answered from the student's timetable", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("any classes on monday"));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("on Monday");
  await expect(page.getByRole("link", { name: "Open timetable" })).toBeVisible();
});

test("an example student signs in with one click", async ({ page }) => {
  await page.goto("/login");
  await enterAs(page, "Aarav");
  await expect(page).toHaveURL(/\/portal\/student/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("a pending assignment links to its subject's assignments tab", async ({ page }, info) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("any assignments pending"));
  // The deck measures the screen after loading (P-100); wait for it before choosing the visible link.
  const deck = page.locator(".step-deck");
  if (await deck.count()) await expect(deck).toHaveAttribute("data-mode", info.project.name === "mobile" ? "deck" : "grid");
  const link = page.locator('section.step[data-step="assignments"] a[href*="tab=assignments#assignment-"]:visible').first(); // the glance button on a phone, the list on wider screens
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/tab=assignments#assignment-/);
  await expect(page.getByRole("tab", { name: /Assignments/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("tr.assign-row.is-target")).toBeVisible();
  await expect(page.getByText("PDF or DOCX, up to 5 MB").first()).toBeVisible();
});

test("who teaches a subject is answered from enrolment", async ({ page }) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("who teaches computer organization"));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("teaches Computer Organization and Architecture (CS2102)");
});

test("the view re-ranks while a follow-up is typed, before Enter", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "Phones show one step at a time; the order list in the Refine popover covers them.");
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("plan my week"));
  const refine = page.getByRole("textbox", { name: "Refine this view" });
  await refine.fill("hide classes");
  await expect(page.locator('section.step[data-step="next_classes"]')).toHaveAttribute("data-live", "leaving");
  await expect(page.locator(".viewbar-order")).toContainText("New order");
  await expect(page).toHaveURL(/q=plan%20my%20week$/); // nothing was submitted
  await refine.press("Escape");
  await expect(page.locator('section.step[data-step="next_classes"]')).not.toHaveAttribute("data-live", /.*/);
  await refine.fill("make it compact");
  await expect(page.locator(".morph")).toHaveClass(/density-compact/);
  await page.goto("/portal/student?q=" + encodeURIComponent("any assignments pending"));
  await refine.fill("also show my exams");
  await expect(page.locator(".step-ghost")).toContainText("Exam countdown");
});

test("the header follows a workflow task across pages and returns to the same step", async ({ page }, info) => {
  await signIn(page, "aarav");
  await page.goto("/portal/student?q=" + encodeURIComponent("can I skip tomorrow"));
  const strip = page.getByRole("navigation", { name: "Current task" });
  await expect(strip).toContainText("Attendance recovery");
  await expect(strip).toContainText("Step 1 of 4");
  await strip.getByRole("link", { name: /^Next: Recovery math/ }).click();
  await expect(strip).toContainText("Step 2 of 4");
  await expect(page).toHaveURL(/#step-recovery$/);
  await expect(page.locator("#step-recovery")).toBeInViewport();
  if (info.project.name !== "mobile") await expect((await sectionMenu(page, "Study")).getByRole("link", { name: /^Attendance/ })).toHaveAttribute("data-task", "true");

  await page.goto("/portal/student/fees");
  await expect(strip).toContainText("Step 2 of 4");
  await strip.getByRole("link", { name: "Resume" }).click();
  await expect(page).toHaveURL(/student?\?q=can%20I%20skip%20tomorrow#step-recovery$/);
  await expect(strip).toContainText("Next: Classes to attend");
  await expect(page.locator("#step-recovery")).toBeInViewport();

  // On the task's own view the pill has no cross, only a way back to Home (W-100); Home's pill ends it.
  await expect(strip.getByRole("button", { name: /^End task/ })).toHaveCount(0);
  await strip.getByRole("link", { name: "Back to Home" }).click();
  await expect(page).toHaveURL(/\/portal\/student$/);
  await expect(strip.getByRole("link", { name: "Resume where you left off" })).toBeVisible();
  await strip.getByRole("button", { name: "End task: Attendance recovery" }).click();
  await expect(strip).toHaveCount(0);
});



test("Home's pill ends a task, and asking again starts it again", async ({ page }) => {
  await signIn(page, "aarav");
  const strip = page.getByRole("navigation", { name: "Current task" });
  const end = () => strip.getByRole("button", { name: /^End task/ });
  const ask = async (q: string) => { const box = await askBox(page); await box.fill(q); await box.press("Enter"); };
  const home = async () => { await strip.getByRole("link", { name: "Back to Home" }).click(); await expect(page).toHaveURL(/\/portal\/student$/); };
  await page.goto("/portal/student?q=" + encodeURIComponent("can I skip tomorrow"));
  await expect(strip).toContainText("Step 1 of 4");
  await expect(end()).toHaveCount(0); // the task's own view: no cross (W-100)
  await home();
  await end().click();
  await expect(strip).toHaveCount(0);

  await page.goto("/portal/student?q=" + encodeURIComponent("can I skip tomorrow"));
  await ask("can I skip tomorrow"); // the view already on screen: no navigation happens, the task starts again
  await expect(strip).toContainText("Step 1 of 4");
  await ask("will I be short of attendance if I skip tomorrow"); // a new address composing the same steps
  await expect(page).toHaveURL(/short/);
  await expect(strip).toContainText("Attendance recovery");

  // Home loaded afresh still shows this tab's task; its cross ends it here and on the server, so a reload stays clear.
  await page.goto("/portal/student");
  await expect(strip.getByRole("link", { name: "Resume where you left off" })).toHaveAttribute("href", /short/);
  await expect(page.getByRole("region", { name: "Continue where you left off" })).toHaveCount(0); // no separate card
  await end().click();
  await expect(strip).toHaveCount(0);
  await page.reload();
  await expect(strip.locator('a[href*="short"]')).toHaveCount(0);
});

test("the view says what it learned from feedback, keeps it on the next visit, and undoes it", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "step tools on hidden deck steps are a desktop check");
  await signIn(page, "ananya");
  const url = "/portal/student?q=" + encodeURIComponent("plan my week");
  await page.goto(url);
  await expect(page.locator("section.step").first()).toBeVisible(); // the view has loaded, so any earlier note shows
  // A clean start: another test (or an earlier run) may have left something learned on this student.
  const forget = page.getByRole("button", { name: "Forget all of this" });
  if (await forget.isVisible()) await forget.click();
  await expect(page.locator(".learned")).toHaveCount(0);
  const before = await steps(page);
  const second = page.locator("section.step").nth(1);
  const name = (await second.locator("h2").innerText()).trim();
  await (await stepMenu(second, name)).getByRole("button", { name: `Hide ${name}` }).click();
  const note = page.locator(".learned");
  await expect(note).toContainText("Remembered for next time");
  await expect(note).toContainText("is hidden because you hid it just now");
  await expect.poll(() => steps(page)).toEqual(before.filter((s) => s !== before[1]));

  await page.goto(url); // the next visit
  expect(await steps(page)).not.toContain(before[1]);
  await expect(note).toContainText("is hidden because you hid it");
  await note.getByRole("button", { name: /^Show / }).click();
  await expect.poll(() => steps(page)).toContain(before[1]);
  await expect(note).toHaveCount(0);
});

test("Home continues the last task on a later visit and explains its suggestions", async ({ page, context }) => {
  await signIn(page, "kabir");
  await page.goto("/portal/student?q=" + encodeURIComponent("can I skip tomorrow"));
  const strip = page.getByRole("navigation", { name: "Current task" });
  await expect(strip).toContainText("Step 1 of");
  await strip.getByRole("link", { name: /^Next: / }).click();
  await expect(strip).toContainText("Step 2 of");
  await page.goto("/portal/student"); // leaving saves the step reached

  // A later visit: a new tab has no session task, so Home's pill comes from the server (W-100: no separate card).
  const later = await context.newPage();
  await later.goto("/portal/student");
  const pill = later.getByRole("navigation", { name: "Current task" });
  await expect(pill).toContainText("Attendance recovery");
  await expect(pill).toContainText("Step 2 of");
  const suggested = later.getByRole("region", { name: "Suggested for you" });
  await expect(suggested.getByRole("link")).not.toHaveCount(0);
  await expect(suggested).toContainText(/below 75%|overdue|exam in|days|start/);
  await pill.getByRole("link", { name: "Resume where you left off" }).click();
  await expect(later).toHaveURL(/student?\?q=can%20I%20skip%20tomorrow#step-/);
  await expect(pill).toContainText("Step 2 of");

  await later.goto("/portal/student");
  await pill.getByRole("button", { name: /^End task/ }).click();
  await expect(pill).toHaveCount(0);
  await later.reload();
  await expect(pill).toHaveCount(0);
});
