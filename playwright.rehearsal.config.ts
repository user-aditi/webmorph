// Demo rehearsal (document 32 G3): the scripted demo (docs/29-DEMO-SCRIPT.md) run end to end twice, on a server with
// the AI interpreter off and on a second server whose Redis cannot be reached.
//   npm run demo:rehearse   (after `npm run build`; uses the browser-test database)
import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

const server = (port: number, env: Record<string, string>) => ({
  ...base.webServer as object,
  command: `npm run start -- --hostname 127.0.0.1 --port ${port}`,
  url: `http://127.0.0.1:${port}/api/health`,
  env: { ...(base.webServer as { env: Record<string, string> }).env, AUTH_BASE_URL: `http://127.0.0.1:${port}`, ...env },
});

export default defineConfig({
  ...base,
  testDir: "./tests/rehearsal",
  workers: 2,
  timeout: 180000,
  webServer: [
    server(3100, {}),
    // Port 1 refuses connections at once: every cache, memory and counter is unavailable, as when Redis is down.
    server(3101, { REDIS_URL: "redis://127.0.0.1:1" }),
  ],
  projects: [
    { name: "ai-off", use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:3100" } },
    { name: "redis-down", use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:3101" } },
  ],
});
