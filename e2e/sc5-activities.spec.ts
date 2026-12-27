import type { APIRequestContext, Page } from "@playwright/test";

import { test, expect } from "./fixtures";
import { apiGet, apiSend, dialog, expectToast } from "./helpers";

/** The timeline list that contains an entry with this text. */
const timelineWith = (page: Page, text: string) =>
  page
    .getByRole("list")
    .filter({ has: page.getByRole("listitem").filter({ hasText: text }) })
    .last();
const entry = (page: Page, text: string | RegExp) => page.getByRole("listitem").filter({ hasText: text });

async function fixture(request: APIRequestContext) {
  const deals = await apiGet(request, "/deals");
  const deal = deals.find((d) => d.stage !== "won" && d.stage !== "lost" && d.contact_id && d.organization_id);
  return deal;
}

test.describe("logging activities", () => {
  test("from a deal: type buttons, contact prefilled, follow-up; shows newest first once on every timeline", async ({
    page,
    request,
  }) => {
    const deal = await fixture(request);
    const text = "Walked through the security questionnaire";
    await page.goto(`/deals/${deal.id}`);
    await page.getByRole("button", { name: "Log activity" }).click();
    const form = dialog(page);
    await expect(form.getByRole("radio", { name: "Note" })).toHaveAttribute("aria-checked", "true");
    await form.getByRole("radio", { name: "Call" }).click();
    await expect(form.getByRole("radio", { name: "Call" })).toHaveAttribute("aria-checked", "true");
    await expect(form.getByLabel("Contact")).toHaveValue(String(deal.contact_id));
    await expect(form.getByLabel("Deal")).toHaveValue(String(deal.id));
    await form.getByLabel(/Description/).fill(text);
    await form.getByLabel("Follow up on").fill("2027-01-08");
    await form.getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Activity saved");

    // newest first on the deal timeline
    await expect(timelineWith(page, text).getByRole("listitem").first()).toContainText(text);
    await expect(entry(page, text)).toHaveCount(1);
    await expect(entry(page, text)).toContainText("Follow up Jan 8, 2027");

    await page.goto(`/contacts/${deal.contact_id}`);
    await expect(timelineWith(page, text).getByRole("listitem").first()).toContainText(text);
    await page.goto(`/organizations/${deal.organization_id}`);
    await expect(entry(page, text)).toHaveCount(1);
    await expect(timelineWith(page, text).getByRole("listitem").first()).toContainText(text);
  });

  test("from a contact: pick one of the offered deals", async ({ page, request }) => {
    const deal = await fixture(request);
    const text = "Agreed the rollout dates";
    await page.goto(`/contacts/${deal.contact_id}`);
    await page.getByRole("button", { name: "Log activity" }).click();
    const form = dialog(page);
    await expect(form.getByLabel("Contact")).toHaveValue(String(deal.contact_id));
    await expect(form.getByLabel("Deal").locator("option", { hasText: deal.name })).toHaveCount(1);
    await form.getByLabel("Deal").selectOption(String(deal.id));
    await form.getByRole("radio", { name: "Email" }).click();
    await form.getByLabel(/Description/).fill(text);
    await form.getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Activity saved");
    await expect(entry(page, text)).toContainText(deal.name);
    await page.goto(`/deals/${deal.id}`);
    await expect(entry(page, text)).toHaveCount(1);
  });

  test("won't save with neither a contact nor a deal", async ({ page, request }) => {
    const deal = await fixture(request);
    await page.goto(`/deals/${deal.id}`);
    await page.getByRole("button", { name: "Log activity" }).click();
    const form = dialog(page);
    await form.getByLabel("Contact").selectOption("");
    await form.getByLabel("Deal").selectOption("");
    await form.getByLabel(/Description/).fill("Orphan");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form).toContainText("Choose a contact or a deal");
  });
});

test.describe("overdue, edit, delete", () => {
  test("an overdue follow-up is marked, and can be ticked off and unticked from the timeline", async ({
    page,
    request,
  }) => {
    const deal = await fixture(request);
    const text = "Chase the signed order form";
    await apiSend(request, "post", "/activities", {
      type: "call",
      description: text,
      occurred_at: "2026-12-10T09:00:00",
      contact_id: deal.contact_id,
      deal_id: deal.id,
      follow_up_date: "2026-12-20",
    });
    await page.goto(`/deals/${deal.id}`);
    const row = entry(page, text);
    await expect(row.getByText("Overdue")).toBeVisible();
    await row.getByRole("checkbox").click();
    await expect(row.getByText("Overdue")).toHaveCount(0);
    await expect(row.getByRole("checkbox")).toBeChecked();
    await row.getByRole("checkbox").click();
    await expect(row.getByRole("checkbox")).not.toBeChecked();
    await expect(row.getByText("Overdue")).toBeVisible();
  });

  test("edit an activity from a timeline", async ({ page, request }) => {
    const deal = await fixture(request);
    await apiSend(request, "post", "/activities", {
      type: "note",
      description: "Before editing",
      occurred_at: "2026-12-25T09:00:00",
      contact_id: deal.contact_id,
      deal_id: deal.id,
    });
    await page.goto(`/deals/${deal.id}`);
    await entry(page, "Before editing").hover();
    await entry(page, "Before editing").getByRole("button", { name: "Edit activity" }).click();
    const form = dialog(page);
    await expect(form.getByLabel(/Description/)).toHaveValue("Before editing");
    await form.getByLabel(/Description/).fill("After editing");
    await form.getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Activity saved");
    await expect(entry(page, "After editing")).toHaveCount(1);
    await expect(entry(page, "Before editing")).toHaveCount(0);
  });

  test("delete asks first, and Cancel keeps it", async ({ page, request }) => {
    const deal = await fixture(request);
    await apiSend(request, "post", "/activities", {
      type: "note",
      description: "Soon gone",
      occurred_at: "2026-12-25T09:00:00",
      contact_id: deal.contact_id,
      deal_id: deal.id,
    });
    await page.goto(`/deals/${deal.id}`);
    await entry(page, "Soon gone").getByRole("button", { name: "Delete activity" }).click();
    await expect(dialog(page).getByRole("heading", { name: "Delete this activity?" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Cancel" }).click();
    await expect(entry(page, "Soon gone")).toHaveCount(1);
    await entry(page, "Soon gone").getByRole("button", { name: "Delete activity" }).click();
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expectToast(page, "Activity deleted");
    await expect(entry(page, "Soon gone")).toHaveCount(0);
  });
});

test.describe("stage changes", () => {
  test("appear on the deal's and organization's timelines with no edit or delete controls", async ({
    page,
    request,
  }) => {
    const deal = await fixture(request);
    await apiSend(request, "post", `/deals/${deal.id}/move`, { stage: "negotiation", index: 0 });
    await page.goto(`/deals/${deal.id}`);
    const change = entry(page, /Moved from .* to Negotiation/).first();
    await expect(change).toBeVisible();
    await expect(change.getByRole("button")).toHaveCount(0);
    await expect(change.getByRole("checkbox")).toHaveCount(0);
    await page.goto(`/organizations/${deal.organization_id}`);
    await expect(entry(page, /Moved from .* to Negotiation/).first()).toBeVisible();
  });
});

test.describe("on the dashboard", () => {
  test("a follow-up marked done there disappears, and unticking it from the timeline brings it back", async ({
    page,
    request,
  }) => {
    const d = await apiGet(request, "/dashboard");
    const target = d.follow_ups.find((f) => f.deal);
    await page.goto("/");
    await page.getByRole("button", { name: /Show all/ }).click();
    const box = page.getByRole("checkbox", {
      name: new RegExp(`Mark follow-up done: ${target.description.slice(0, 15)}`),
    });
    await expect(box).toBeVisible();
    await box.click();
    await expect(box).toHaveCount(0);
    await page.goto(`/deals/${target.deal.id}`);
    const row = entry(page, target.description);
    await expect(row.getByRole("checkbox")).toBeChecked();
    await row.getByRole("checkbox").click();
    await expect(row.getByRole("checkbox")).not.toBeChecked();
    await page.goto("/");
    await page.getByRole("button", { name: /Show all/ }).click();
    await expect(page.getByText(target.description)).toBeVisible();
  });

  test("a stage change shows in recent activity", async ({ page, request }) => {
    const deal = await fixture(request);
    await apiSend(request, "post", `/deals/${deal.id}/move`, { stage: "negotiation", index: 0 });
    await page.goto("/");
    await expect(page.getByText(/Moved from .* to Negotiation/).first()).toBeVisible();
  });

  test("a move to Lost shows its reason in recent activity", async ({ page, request }) => {
    const deal = await fixture(request);
    await apiSend(request, "post", `/deals/${deal.id}/move`, {
      stage: "lost",
      index: 0,
      lost_reason: "Went with a rival",
    });
    await page.goto("/");
    const recent = page.getByRole("list").filter({ hasText: /Moved from .* to Lost/ });
    await expect(recent.getByText("Reason: Went with a rival")).toBeVisible();
  });
});
