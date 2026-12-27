import type { Page } from "@playwright/test";

import { test, expect } from "./fixtures";
import { apiGet, apiSend } from "./helpers";

const compact = (v: number) => {
  const trim = (n: number) => String(Number(n.toFixed(1)));
  return v >= 1_000_000 ? `$${trim(v / 1_000_000)}M` : v >= 1_000 ? `$${trim(v / 1_000)}K` : `$${v}`;
};
const tile = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const panel = (page: Page, heading: string) =>
  page.locator("section", { has: page.getByRole("heading", { name: heading }) });

test("the summary sentence and date", async ({ page, request }) => {
  const d = await apiGet(request, "/dashboard");
  const change = Math.round(
    ((d.won_this_month.value - d.won_this_month.last_month_value) / d.won_this_month.last_month_value) * 100,
  );
  await page.goto("/");
  await expect(page.getByText("Saturday, December 26", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `Good afternoon. December is up ${change}% on November, with ${d.follow_ups.length} follow-ups waiting on you.`,
  );
});

test("headline tiles match the seeded figures", async ({ page, request }) => {
  const d = await apiGet(request, "/dashboard");
  await page.goto("/");
  await expect(tile(page, "Open pipeline")).toContainText(compact(d.open.value));
  await expect(tile(page, "Open pipeline")).toContainText(`${d.open.count} open deals`);
  await expect(tile(page, "Open pipeline")).toContainText(`${d.open.late_count} late`);
  await expect(tile(page, "Expected revenue")).toContainText(compact(d.open.expected));
  await expect(tile(page, "Expected revenue")).toContainText(
    `${Math.round((d.open.expected / d.open.value) * 100)}% of open value`,
  );
  await expect(tile(page, "Won this month")).toContainText(compact(d.won_this_month.value));
  await expect(tile(page, "Won this month")).toContainText("on last month");
  await expect(tile(page, "Win rate")).toContainText(`${Math.round(d.win_rate * 100)}%`);
  await expect(tile(page, "Win rate")).toContainText(`${d.won_12} won, ${d.lost_12} lost`);
});

test("the funnel counts per concern 7, and the charts show tooltips", async ({ page, request }) => {
  const d = await apiGet(request, "/dashboard");
  await page.goto("/");
  const stages = ["new", "qualified", "proposal", "negotiation", "won"];
  for (const [i, f] of d.funnel.entries()) {
    const row = page.locator(`[data-stage="${stages[i]}"]`);
    await expect(row).toContainText(compact(f.value));
    await expect(row).toContainText(`${f.count} ${f.count === 1 ? "deal" : "deals"}`);
  }
  for (let i = 1; i < d.funnel.length; i++) expect(d.funnel[i - 1].value).toBeGreaterThanOrEqual(d.funnel[i].value);
  await page.locator('[data-stage="qualified"]').hover();
  await expect(page.getByText("Value reaching this stage")).toBeVisible();

  const line = page.getByRole("img", { name: /Revenue won per month/ });
  await expect(line).toContainText(compact(d.months.at(-1).won_value));
  const box = (await line.boundingBox())!;
  await page.mouse.move(box.x + box.width - 40, box.y + box.height / 2);
  await expect(page.getByText("December 2026 (so far)")).toBeVisible();
  await expect(
    page.locator(".recharts-tooltip-wrapper").getByText(`$${d.months.at(-1).won_value.toLocaleString("en-US")}`),
  ).toBeVisible();

  const bars = page.getByRole("img", { name: /Deals won and lost per month/ });
  const bb = (await bars.boundingBox())!;
  await page.mouse.move(bb.x + bb.width - 30, bb.y + bb.height / 2);
  await expect(page.locator(".recharts-tooltip-wrapper").getByText("December 2026")).toBeVisible();
});

test("follow-ups: the first five, overdue first, and Show all N", async ({ page, request }) => {
  const d = await apiGet(request, "/dashboard");
  expect(d.follow_ups.length).toBeGreaterThan(5);
  await page.goto("/");
  const items = panel(page, "Follow-ups").getByRole("listitem");
  await expect(items).toHaveCount(5);
  await expect(items.first()).toContainText(d.follow_ups[0].description.slice(0, 20));
  await expect(items.first().getByText("Overdue")).toBeVisible();
  await page.getByRole("button", { name: `Show all ${d.follow_ups.length}` }).click();
  await expect(items).toHaveCount(d.follow_ups.length);
});

test("recent activity shows five entries, newest first", async ({ page, request }) => {
  const d = await apiGet(request, "/dashboard");
  await page.goto("/");
  const entries = panel(page, "Recent activity").getByRole("listitem");
  await expect(entries).toHaveCount(5);
  const newest = d.recent[0];
  await expect(entries.first()).toContainText(newest.kind === "activity" ? newest.description : newest.text);
});

test("marking a deal Won raises Won this month and the chart's last point; a new follow-up appears", async ({
  page,
  request,
}) => {
  const before = await apiGet(request, "/dashboard");
  const deal = (await apiGet(request, "/deals")).find((x) => x.stage === "negotiation");
  await page.goto("/");
  await expect(tile(page, "Won this month")).toContainText(compact(before.won_this_month.value));
  await apiSend(request, "post", `/deals/${deal.id}/move`, { stage: "won", index: 0 });
  await apiSend(request, "post", "/activities", {
    type: "call",
    description: "Brand new follow-up",
    occurred_at: "2026-12-26T14:00:00",
    contact_id: deal.contact_id,
    deal_id: deal.id,
    follow_up_date: "2026-12-27",
  });
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Pipeline" }).click();
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Dashboard" }).click();
  const after = await apiGet(request, "/dashboard");
  expect(after.won_this_month.value).toBe(before.won_this_month.value + deal.value);
  await expect(tile(page, "Won this month")).toContainText(compact(after.won_this_month.value));
  await expect(page.getByRole("img", { name: /Revenue won per month/ })).toContainText(
    compact(after.months.at(-1).won_value),
  );
  await page.getByRole("button", { name: /Show all/ }).click();
  await expect(panel(page, "Follow-ups").getByText("Brand new follow-up")).toBeVisible();
});
