import { defineConfig } from "@playwright/test";

const port = "47326";
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.mjs",
  use: {
    baseURL,
    channel: process.env.WAKAMEKURI_BROWSER || undefined,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true } },
  ],
  webServer: { command: "node scripts/serve.mjs", url: baseURL, env: { PORT: port } },
});
