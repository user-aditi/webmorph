// Measured page speed (document 32 F2, CLAIMS.md C21): the browser-test server and data, one page load at a time.
//   npm run speed:measure   → fixtures/evaluation/results/speed.json
// Not part of CI: timings from shared CI machines are noise. Run it on a quiet machine after `npm run build`.
import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testDir: "./tests/speed",
  workers: 1,
  fullyParallel: false,
  reporter: "list",
  timeout: 600000,
  projects: [{ name: "speed" }],
});
