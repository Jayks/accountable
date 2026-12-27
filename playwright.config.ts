import { defineConfig } from "@playwright/test";

// Nothing here is random: Playwright loads this file again in every worker.
export const API_PORT = 8765;
export const WEB_PORT = 5175;
export const DB_PATH = "test-results/e2e.db";
export const FIXED_NOW = "2026-12-26T14:30:00";

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  fullyParallel: false,
  outputDir: "test-results/e2e",
  // In CI also write the HTML report to playwright-report/, which the CI job uploads when it fails.
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: { baseURL: `http://localhost:${WEB_PORT}`, channel: "chrome", viewport: { width: 1280, height: 900 } },
  webServer: [
    {
      command: `uv run uvicorn backend.app.main:app --port ${API_PORT}`,
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      env: { ACCOUNTABLE_DB: DB_PATH, ACCOUNTABLE_NOW: FIXED_NOW },
    },
    {
      command: `npm run dev -w frontend -- --port ${WEB_PORT} --bypass-lock`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      env: { ACCOUNTABLE_BACKEND_PORT: String(API_PORT) },
    },
  ],
});
