import { defineConfig, devices } from "@playwright/test";
import { getServerEnv } from "./src/services/env";
import { browserTestEnvironment } from "./scripts/e2e-environment";
const isolated=browserTestEnvironment(getServerEnv().DATABASE_URL);
// Test workers and the managed server must use the same isolated database.
process.env.DATABASE_URL=isolated.databaseUrl;
process.env.WEBMORPH_E2E="1";
// Browser tests never call a paid/external model, even if local development enables it.
process.env.LLM_ENABLED="false";
// The suite reads the example term as of one fixed day (a Saturday), so it does not change as the real date moves on.
process.env.DEMO_DATE="2026-12-05";
// Setup (accounts, sign-in) and the test server share one test-only secret and origin; CI has no .env (W-109).
const e2eAuth={ AUTH_SECRET:"webmorph-local-e2e-secret-not-for-deployment-2026", AUTH_BASE_URL:"http://127.0.0.1:3100" };
Object.assign(process.env,e2eAuth);
export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  // One production server serves every worker. At six, sign-in hashing and composed views saturate it and pages time
  // out (W-107: 19 failures locally at six, none at three); the 4-core CI runner gets two and one retry.
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  // Composed views render several server steps; under a fully parallel run they can exceed the 5 s default.
  expect: { timeout: 15000 },
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" } },
  ],
  webServer: {
    env: { DATABASE_URL:isolated.databaseUrl, WEBMORPH_E2E:"1", LLM_ENABLED:"false", DEMO_SIGN_IN:"true", DEMO_PRIVATE_COPIES:"true", DEMO_DATE:"2026-12-05", ...e2eAuth, AUTH_CREDENTIAL_LIMIT_PER_MINUTE: "160" },
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100/api/health",
    reuseExistingServer: false,
    timeout: 60000,
  },
});
