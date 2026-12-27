import { expect, test as base, type Page } from "@playwright/test";

import { API_PORT } from "../playwright.config";
import { runSeed } from "./helpers";

type Fixtures = {
  /** Declare failed responses a test causes on purpose (Chrome logs each one as a console error). */
  expectFailedResponses: (...statuses: number[]) => void;
};

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** The failed-response statuses declared for each test's page, read when Chrome logs a failed response. */
const allowedStatuses = new WeakMap<Page, number[]>();

/**
 * Every test runs through this: it reseeds the database, starts the browser's clock at the
 * server's current time, and fails the test on any console error or warning, page error, or
 * request to a host other than localhost.
 */
export const test = base.extend<Fixtures>({
  expectFailedResponses: async ({ page }, use) => {
    await use((...statuses) => allowedStatuses.get(page)?.push(...statuses));
  },

  page: async ({ page, request }, use) => {
    const allowed: number[] = [];
    allowedStatuses.set(page, allowed);
    runSeed();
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
      if (url.protocol.startsWith("http") && !LOCAL_HOSTS.has(url.hostname))
        problems.push(`request beyond localhost: ${req.url()}`);
    });

    await use(page);
    expect(problems, "console, page and network problems").toEqual([]);
  },
});

export { expect };
export type { Page };
