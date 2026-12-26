import { execFileSync } from "node:child_process";

import { expect, test as base, type Page } from "@playwright/test";

import { API_PORT, DB_PATH, FIXED_NOW } from "../playwright.config";

type Fixtures = {
  allowedStatuses: number[];
  /** Declare failed responses a test causes on purpose (Chrome logs each one as a console error). */
  expectFailedResponses: (...statuses: number[]) => void;
};

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * Every test runs through this: it reseeds the database, starts the browser's clock at the
 * server's current time, and fails the test on any console error or warning, page error, or
 * request to a host other than localhost.
 */
export const test = base.extend<Fixtures>({
  allowedStatuses: async ({}, use) => {
    await use([]);
  },
  expectFailedResponses: async ({ allowedStatuses }, use) => {
    await use((...statuses) => allowedStatuses.push(...statuses));
  },

  page: async ({ page, request, allowedStatuses: allowed }, use) => {
    execFileSync("uv", ["run", "python", "-m", "backend.app.crm.seed"], {
      env: { ...process.env, ACCOUNTABLE_DB: DB_PATH, ACCOUNTABLE_NOW: FIXED_NOW },
      stdio: "pipe",
    });
    const health = await (await request.get(`http://localhost:${API_PORT}/api/health`)).json();
    await page.clock.install({ time: new Date(health.now) });

    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() !== "error" && message.type() !== "warning") return;
      const text = message.text();
      const failedResponse = /Failed to load resource: the server responded with a status of (\d+)/.exec(text);
      if (failedResponse && allowed.includes(Number(failedResponse[1]))) return;
      problems.push(`console ${message.type()}: ${text}`);
    });
    page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (url.protocol.startsWith("http") && !LOCAL_HOSTS.has(url.hostname)) problems.push(`request beyond localhost: ${req.url()}`);
    });

    await use(page);
    expect(problems, "console, page and network problems").toEqual([]);
  },
});

export { expect };
export type { Page };
