import { execFileSync } from "node:child_process";

import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

import type { TimelineEntry } from "../frontend/src/features/activities/api";
import type { Contact, ContactDetail } from "../frontend/src/features/contacts/api";
import type { Dashboard } from "../frontend/src/features/dashboard/api";
import type { Deal } from "../frontend/src/features/deals/api";
import type { Organization, OrganizationDetail } from "../frontend/src/features/organizations/api";
import type { DeletePreview } from "../frontend/src/shared/ui/ConfirmDeleteDialog";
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

export type { Contact, DeletePreview };

/** What each API path the tests read returns. The record types are the frontend's, which describe the API. */
type ApiReads = {
  "/organizations": Organization[];
  "/contacts": Contact[];
  "/deals": Deal[];
  "/dashboard": Dashboard;
  [path: `/organizations/${number}`]: OrganizationDetail;
  [path: `/contacts/${number}`]: ContactDetail;
  [path: `/deals/${number}`]: Deal;
  [path: `/${"organizations" | "contacts" | "deals"}/${number}/timeline`]: TimelineEntry[];
  [path: `/${"organizations" | "contacts" | "deals"}/${number}/delete-preview`]: DeletePreview;
};

/** What a create through the API returns. */
type ApiCreates = { "/organizations": Organization; "/deals": Deal };

/** Read from the backend, to work out what a screen should show. */
export async function apiGet<P extends keyof ApiReads>(request: APIRequestContext, path: P): Promise<ApiReads[P]> {
  const response = await request.get(`${API}${path}`);
  expect(response.ok(), `GET ${path}`).toBe(true);
  return response.json();
}

/** Set-up that is not under test: change data directly through the API. */
export async function apiSend(
  request: APIRequestContext,
  method: "post" | "put" | "delete",
  path: string,
  data?: unknown,
): Promise<void> {
  const response = await request[method](`${API}${path}`, { data });
  expect(response.ok(), `${method} ${path}`).toBe(true);
}

/** Set-up that is not under test: make a record directly through the API, and return it. */
export async function apiCreate<P extends keyof ApiCreates>(
  request: APIRequestContext,
  path: P,
  data: unknown,
): Promise<ApiCreates[P]> {
  const response = await request.post(`${API}${path}`, { data });
  expect(response.ok(), `post ${path}`).toBe(true);
  return response.json();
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

// ---- the pipeline board ----

export const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
export const boardCard = (page: Page, id: number) => page.locator(`[data-deal-id="${id}"]`);

/** Deal ids in the order a column or section shows them. */
export async function boardOrder(page: Page, name: string): Promise<number[]> {
  await expect(page.locator("[data-deal-id]").first()).toBeVisible(); // the board has loaded
  const ids = await region(page, name)
    .locator("[data-deal-id]")
    .evaluateAll((nodes) => nodes.map((n) => Number(n.getAttribute("data-deal-id"))));
  return ids;
}

/**
 * Drag with the mouse the way a person does: press, move a little to start the drag, travel in
 * steps, release. `at` is where on the target to let go: the top or bottom edge, or the middle.
 */
export async function drag(page: Page, source: Locator, target: Locator, at: "top" | "middle" | "bottom" = "middle") {
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const x = to.x + to.width / 2;
  const y = at === "top" ? to.y + 3 : at === "bottom" ? to.y + to.height - 3 : to.y + to.height / 2;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 12, { steps: 3 });
  await page.mouse.move(x, y, { steps: 14 });
  await page.mouse.up();
  await page.waitForTimeout(80); // dnd-kit swallows clicks for 50ms after a drop; a person is never that quick
}

/** Open deals in a stage, as the server orders them. */
export async function stageDeals(request: APIRequestContext, stage: string) {
  const all = await apiGet(request, "/deals");
  return all.filter((d) => d.stage === stage).sort((a, b) => a.position - b.position);
}
