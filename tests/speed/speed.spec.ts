import { askBox } from "../e2e/shell";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import fs from "node:fs";

// Each page is loaded RUNS times after one warm-up, as Aarav, in two settings: a desktop, and a phone with a
// four-times slower CPU on a fast 4G connection. Recorded per load: server response (TTFB), Largest Contentful
// Paint, cumulative layout shift, and for composed views the time until every step's content has streamed in.
const RUNS = 8;
const origin = "http://127.0.0.1:3100";
const account = (key: string) => JSON.parse(fs.readFileSync(".local/e2e-personas.json", "utf8")).accounts[key];
const morph = (q: string) => "/portal/student?q=" + encodeURIComponent(q);
const pages: [string, string][] = [
  ["Home", "/portal/student"],
  ["“can I skip tomorrow” (rules)", morph("can I skip tomorrow")],
  ["“plan my week” (rules)", morph("plan my week")],
  ["“what is the attendance policy” (answer)", morph("what is the attendance policy")],
  ["Attendance page", "/portal/student/attendance"],
];
type Sample = { ttfb: number; lcp: number; cls: number; stepsReady: number | null };

async function measure(page: Page, url: string): Promise<Sample> {
  await page.goto(url, { waitUntil: "load" });
  const steps = page.locator("section.step[data-step]");
  if (await steps.count()) await expect(page.locator("section.step .skeleton")).toHaveCount(0, { timeout: 30000 });
  return page.evaluate(() => new Promise<Sample>((resolve) => {
    let lcp = 0, cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) cls += e.value; }).observe({ type: "layout-shift", buffered: true });
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    const ready = document.querySelectorAll("section.step[data-step]").length ? performance.now() : null;
    setTimeout(() => resolve({ ttfb: nav.responseStart - nav.requestStart, lcp, cls, stepsReady: ready }), 250);
  }));
}

/**
 * Responsiveness, as Interaction to Next Paint counts it: from a key press or click until the next frame is painted
 * (Event Timing API, entries of 16 ms or more). Typing a request into the search box runs the live preview on every
 * key; opening "Why this layout?" shows the score table. The worst interaction of each run is kept.
 */
async function responsiveness(page: Page) {
  const watch = () => page.evaluate(() => { (window as unknown as { __ev: number[] }).__ev = []; new PerformanceObserver((l) => { for (const e of l.getEntries() as (PerformanceEntry & { interactionId?: number })[]) if (e.interactionId) (window as unknown as { __ev: number[] }).__ev.push(e.duration); }).observe({ type: "event", buffered: false, durationThreshold: 16 } as PerformanceObserverInit); });
  const worst = async () => { await page.waitForTimeout(300); return page.evaluate(() => Math.max(16, ...(window as unknown as { __ev: number[] }).__ev)); };
  const typing: number[] = [], opening: number[] = [];
  for (let i = 0; i < 3; i++) {
    await page.goto("/portal/student?q=" + encodeURIComponent("plan my week"), { waitUntil: "load" });
    await expect(page.locator("section.step .skeleton")).toHaveCount(0, { timeout: 30000 });
    await page.waitForTimeout(500);
    const box = await askBox(page); // phones: the Ask sheet opens before timing starts
    await watch();
    await box.click();
    await box.pressSequentially("can I skip tomorrow", { delay: 40 });
    typing.push(await worst());
    await box.press("Escape");
    await watch();
    await page.getByText("Why this layout?").click();
    opening.push(await worst());
  }
  return { typingWorstMs: ms(Math.max(...typing)), whyThisLayoutMs: ms(Math.max(...opening)), runs: 3 };
}

const quantile = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]; };
const ms = (n: number) => Math.round(n);

async function setting(context: BrowserContext, phone: boolean) {
  const page = await context.newPage();
  if (phone) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
  }
  expect((await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin }, data: account("aarav") })).status()).toBe(200);
  const rows = [];
  for (const [name, url] of pages) {
    await measure(page, url); // warm-up: compiles nothing in production, but fills the snapshot cache like a real second visit
    const samples: Sample[] = [];
    for (let i = 0; i < RUNS; i++) samples.push(await measure(page, url));
    const pick = (k: "ttfb" | "lcp") => ({ p50: ms(quantile(samples.map((s) => s[k]), 0.5)), p95: ms(quantile(samples.map((s) => s[k]), 0.95)) });
    const ready = samples.map((s) => s.stepsReady).filter((x): x is number => x !== null);
    rows.push({
      page: name, url, runs: RUNS, ttfbMs: pick("ttfb"), lcpMs: pick("lcp"),
      clsMax: Number(Math.max(...samples.map((s) => s.cls)).toFixed(3)),
      stepsReadyMs: ready.length ? { p50: ms(quantile(ready, 0.5)), p95: ms(quantile(ready, 0.95)) } : null,
    });
  }
  const interaction = await responsiveness(page);
  await page.close();
  return { rows, interaction };
}

test("measure page speed", async ({ browser }) => {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const result = {
    schemaVersion: 1, ranAt: new Date().toISOString(), runsPerPage: RUNS,
    server: "production build (next start) on the local machine, browser-test data, AI off (rules)",
    settings: { desktop: "1440×900, no throttling", phone: "390×844, CPU ×4 slower, 150 ms latency, 9 Mbps down" },
    desktop: [] as Awaited<ReturnType<typeof setting>>["rows"], phone: [] as Awaited<ReturnType<typeof setting>>["rows"],
    responsiveness: {} as Record<"desktop" | "phone", Awaited<ReturnType<typeof responsiveness>>>,
  };
  for (const [k, ctx, slow] of [["desktop", desktop, false], ["phone", phone, true]] as const) {
    const { rows, interaction } = await setting(ctx, slow);
    result[k] = rows; result.responsiveness[k] = interaction;
  }
  fs.writeFileSync("fixtures/evaluation/results/speed.json", JSON.stringify(result, null, 2) + "\n");
  for (const k of ["desktop", "phone"] as const) console.log(`${k.padEnd(7)} responsiveness: typing worst ${result.responsiveness[k].typingWorstMs} ms · "Why this layout?" ${result.responsiveness[k].whyThisLayoutMs} ms`);
  for (const k of ["desktop", "phone"] as const) for (const r of result[k]) console.log(`${k.padEnd(7)} ${r.page.padEnd(44)} TTFB ${r.ttfbMs.p50}/${r.ttfbMs.p95} ms · LCP ${r.lcpMs.p50}/${r.lcpMs.p95} ms · CLS ≤ ${r.clsMax}${r.stepsReadyMs ? ` · steps ${r.stepsReadyMs.p50}/${r.stepsReadyMs.p95} ms` : ""}`);
});
