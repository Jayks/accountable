import { execFileSync } from "node:child_process";

import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

import { API_PORT, DB_PATH, FIXED_NOW } from "../playwright.config";

export const SECTIONS = ["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline"] as const;

/** Click a tab in the top bar. */
export async function openSection(page: Page, name: (typeof SECTIONS)[number]) {
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name }).click();
}

export async function expectActiveTab(page: Page, name: (typeof SECTIONS)[number]) {
  const nav = page.getByRole("navigation", { name: "Sections" });
  await expect(nav.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
  for (const other of SECTIONS.filter((s) => s !== name)) {
    await expect(nav.getByRole("link", { name: other })).not.toHaveAttribute("aria-current", "page");
  }
}

export const API = `http://localhost:${API_PORT}/api`;

/** Read from the backend, to work out what a screen should show. */
export async function apiGet<T = any>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(`${API}${path}`);
  expect(response.ok(), `GET ${path}`).toBe(true);
  return response.json();
}

/** Set-up that is not under test: change data directly through the API. */
export async function apiSend(request: APIRequestContext, method: "post" | "put" | "delete", path: string, data?: unknown) {
  const response = await request[method](`${API}${path}`, { data });
  expect(response.ok(), `${method} ${path}`).toBe(true);
  return response.status() === 204 ? null : response.json();
}

/** The same command as `npm run seed`. */
export function runSeed() {
  execFileSync("uv", ["run", "python", "-m", "backend.app.crm.seed"], {
    env: { ...process.env, ACCOUNTABLE_DB: DB_PATH, ACCOUNTABLE_NOW: FIXED_NOW },
    stdio: "pipe",
  });
}

export const tableRow = (page: Page, text: string | RegExp) => page.getByRole("row").filter({ hasText: text });

export async function rowAction(row: Locator, action: "Edit" | "Delete") {
  await row.hover();
  await row.getByRole("button", { name: new RegExp(`^${action} `) }).click();
}

export async function expectToast(page: Page, text: string) {
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible();
}

export const dialog = (page: Page) => page.getByRole("dialog");

/** Names in the first column, in the order shown. */
export async function firstColumn(page: Page): Promise<string[]> {
  return page.locator("tbody tr td:first-child").allInnerTexts();
}
