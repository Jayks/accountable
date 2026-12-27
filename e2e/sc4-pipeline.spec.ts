import type { APIRequestContext, Page } from "@playwright/test";

import { test, expect } from "./fixtures";
import { apiCreate, apiGet, boardCard, boardOrder, dialog, drag, expectToast, region, stageDeals } from "./helpers";

const TODAY = "2026-12-26";
const money = (n: number) => `$${n.toLocaleString("en-US")}`;
/** A key press, then a beat for dnd-kit to work out what is under the card (a person is slower than a frame). */
const key = async (page: Page, name: string) => {
  await page.keyboard.press(name);
  await page.waitForTimeout(120);
};
const getDeal = (request: APIRequestContext, id: number) => apiGet(request, `/deals/${id}`);

test.describe("the board", () => {
  test("cards show their fields, and clicking one opens the deal", async ({ page, request }) => {
    const [deal] = await stageDeals(request, "proposal");
    await page.goto("/pipeline");
    await expect(page.getByRole("heading", { name: "Pipeline", level: 1 })).toBeVisible();
    const card = boardCard(page, deal.id);
    await expect(card).toContainText(deal.name);
    await expect(card).toContainText(deal.organization_name);
    await expect(card).toContainText(`${deal.probability}%`);
    await expect(card.locator('[title="' + deal.contact_name + '"]')).toBeVisible();
    // on the organization line, away from the deal's name: anywhere on the card opens it
    const cardBox = (await card.boundingBox())!;
    const orgBox = (await card.getByText(deal.organization_name, { exact: true }).boundingBox())!;
    await card.click({ position: { x: cardBox.width / 2, y: orgBox.y - cardBox.y + orgBox.height / 2 } });
    await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`));
    await expect(page.getByRole("heading", { name: deal.name, level: 1 })).toBeVisible();
  });

  test("late deals show the Late badge with their close date", async ({ page, request }) => {
    const late = (await apiGet(request, "/deals")).filter((d) => d.late);
    expect(late.length).toBeGreaterThan(0);
    await page.goto("/pipeline");
    for (const d of late) await expect(boardCard(page, d.id)).toContainText(/Late · [A-Z][a-z]{2} \d+/);
    await expect(page.getByText(/^Late ·/)).toHaveCount(late.length);
  });

  test("column headers and the summary show counts, values and expected revenue", async ({ page, request }) => {
    const open = (await apiGet(request, "/deals")).filter((d) =>
      ["new", "qualified", "proposal", "negotiation"].includes(d.stage),
    );
    await page.goto("/pipeline");
    const summary = page.getByLabel("Open deals", { exact: true });
    await expect(summary).toContainText(String(open.length));
    await expect(summary).toContainText(money(open.reduce((s, d) => s + d.value, 0)));
    await expect(summary).toContainText(money(open.reduce((s, d) => s + d.expected_revenue, 0)));
    for (const [name, key] of [
      ["New", "new"],
      ["Qualified", "qualified"],
      ["Proposal", "proposal"],
      ["Negotiation", "negotiation"],
    ]) {
      const inStage = open.filter((d) => d.stage === key);
      await expect(
        region(page, name).getByLabel(`${inStage.length} ${inStage.length === 1 ? "deal" : "deals"}`),
      ).toBeVisible();
    }
  });

  test("the Closed column says last 90 days and leaves out older deals; its header and sections show won and lost", async ({
    page,
    request,
  }) => {
    const all = await apiGet(request, "/deals");
    const cutoff = "2026-09-27";
    const shown = (stage: string) => all.filter((d) => d.stage === stage && d.close_date >= cutoff);
    const hidden = all.filter((d) => ["won", "lost"].includes(d.stage) && d.close_date < cutoff);
    await page.goto("/pipeline");
    const closed = region(page, "Closed");
    await expect(closed).toContainText("last 90 days");
    await expect(region(page, "Won")).toContainText(`Won · ${shown("won").length}`);
    await expect(region(page, "Lost")).toContainText(`Lost · ${shown("lost").length}`);
    expect(await boardOrder(page, "Won")).toEqual(
      shown("won")
        .sort((a, b) => a.position - b.position)
        .map((d) => d.id),
    );
    for (const d of hidden) await expect(boardCard(page, d.id)).toHaveCount(0);
    for (const d of shown("lost").filter((x) => x.lost_reason))
      await expect(boardCard(page, d.id)).toContainText(`Reason: ${d.lost_reason}`);
  });
});

test.describe("dragging", () => {
  test("to another open column: stage and probability change on the board and in the deals table, totals update", async ({
    page,
    request,
  }) => {
    const [deal] = await stageDeals(request, "new");
    const before = { n: (await stageDeals(request, "new")).length, q: (await stageDeals(request, "qualified")).length };
    await page.goto("/pipeline");
    await drag(page, boardCard(page, deal.id), region(page, "Qualified"), "top");
    await expect(region(page, "Qualified").locator(`[data-deal-id="${deal.id}"]`)).toBeVisible();
    await expect(
      region(page, "Qualified").getByLabel(`${before.q + 1} ${before.q + 1 === 1 ? "deal" : "deals"}`),
    ).toBeVisible();
    await expect(
      region(page, "New").getByLabel(`${before.n - 1} ${before.n - 1 === 1 ? "deal" : "deals"}`),
    ).toBeVisible();
    await expect(boardCard(page, deal.id)).toContainText("25%");
    await expect.poll(async () => (await getDeal(request, deal.id)).stage).toBe("qualified");
    const saved = await getDeal(request, deal.id);
    expect(saved.probability).toBe(25);
    expect(saved.close_date).toBe(deal.close_date); // moving between open stages keeps the date
    expect((await boardOrder(page, "Qualified"))[0]).toBe(deal.id); // dropped at the top

    await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Deals" }).click();
    await page.getByRole("searchbox", { name: "Search deals", exact: true }).fill(deal.name);
    await expect(page.getByRole("row").filter({ hasText: deal.name })).toContainText("Qualified");
  });

  test("within a column, higher and lower, and the order holds after a reload", async ({ page, request }) => {
    const col = await stageDeals(request, "qualified");
    expect(col.length).toBeGreaterThanOrEqual(3);
    const [a, b, c] = col;
    await page.goto("/pipeline");
    // top card to below the third
    await drag(page, boardCard(page, a.id), boardCard(page, c.id), "bottom");
    await expect
      .poll(() => boardOrder(page, "Qualified"))
      .toEqual([b.id, c.id, a.id, ...col.slice(3).map((d) => d.id)]);
    await expect
      .poll(async () => (await stageDeals(request, "qualified")).map((d) => d.id))
      .toEqual([b.id, c.id, a.id, ...col.slice(3).map((d) => d.id)]);
    // and back up to the top
    await drag(page, boardCard(page, a.id), boardCard(page, b.id), "top");
    await expect.poll(() => boardOrder(page, "Qualified")).toEqual(col.map((d) => d.id));
    await page.reload();
    expect(await boardOrder(page, "Qualified")).toEqual(col.map((d) => d.id));
    // a move within a column is not a stage change
    const timeline = await apiGet(request, `/deals/${a.id}/timeline`);
    expect(timeline.filter((e) => e.kind === "stage_change" && e.at.startsWith(TODAY))).toHaveLength(0);
  });

  test("within the Won section, the order holds after a reload", async ({ page }) => {
    await page.goto("/pipeline");
    const order = await boardOrder(page, "Won");
    expect(order.length).toBeGreaterThanOrEqual(3);
    await drag(page, boardCard(page, order[0]), boardCard(page, order[2]), "bottom");
    const expected = [order[1], order[2], order[0], ...order.slice(3)];
    await expect.poll(() => boardOrder(page, "Won")).toEqual(expected);
    await page.reload();
    expect(await boardOrder(page, "Won")).toEqual(expected);
  });

  test("to Won: the close date becomes today", async ({ page, request }) => {
    const [deal] = await stageDeals(request, "negotiation");
    await page.goto("/pipeline");
    await drag(page, boardCard(page, deal.id), region(page, "Won"), "top");
    await expect(region(page, "Won").locator(`[data-deal-id="${deal.id}"]`)).toBeVisible();
    await expect.poll(async () => (await getDeal(request, deal.id)).stage).toBe("won");
    const saved = await getDeal(request, deal.id);
    expect(saved).toMatchObject({ probability: 100, close_date: TODAY });
    expect((await boardOrder(page, "Won"))[0]).toBe(deal.id);
    await page.reload();
    expect((await boardOrder(page, "Won"))[0]).toBe(deal.id);
  });

  test("to Lost asks why: Mark as lost with a reason shows it on the card and the deal page", async ({
    page,
    request,
  }) => {
    const [deal] = await stageDeals(request, "proposal");
    await page.goto("/pipeline");
    await drag(page, boardCard(page, deal.id), region(page, "Lost"), "top");
    await expect(dialog(page).getByRole("heading", { name: "Mark as lost" })).toBeVisible();
    await dialog(page)
      .getByLabel(/Why was it lost/)
      .fill("Budget moved to next year");
    await dialog(page).getByRole("button", { name: "Mark as lost" }).click();
    await expect(region(page, "Lost").locator(`[data-deal-id="${deal.id}"]`)).toContainText(
      "Reason: Budget moved to next year",
    );
    await expect.poll(async () => (await getDeal(request, deal.id)).stage).toBe("lost");
    expect(await getDeal(request, deal.id)).toMatchObject({
      lost_reason: "Budget moved to next year",
      close_date: TODAY,
      probability: 0,
    });
    await boardCard(page, deal.id).getByRole("link").click();
    await expect(page.getByText("Budget moved to next year").first()).toBeVisible();
  });

  test("Cancel in the lost dialog puts the card back", async ({ page, request }) => {
    const [deal] = await stageDeals(request, "proposal");
    const order = await stageDeals(request, "proposal");
    await page.goto("/pipeline");
    await drag(page, boardCard(page, deal.id), region(page, "Lost"), "top");
    await dialog(page).getByRole("button", { name: "Cancel" }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect(await boardOrder(page, "Proposal")).toEqual(order.map((d) => d.id));
    expect((await getDeal(request, deal.id)).stage).toBe("proposal");
  });

  test("Mark as lost with no reason is allowed", async ({ page, request }) => {
    const [deal] = await stageDeals(request, "new");
    await page.goto("/pipeline");
    await drag(page, boardCard(page, deal.id), region(page, "Lost"), "top");
    await dialog(page).getByRole("button", { name: "Mark as lost" }).click();
    await expect.poll(async () => (await getDeal(request, deal.id)).stage).toBe("lost");
    expect((await getDeal(request, deal.id)).lost_reason).toBeNull();
  });

  test("a move the server rejects puts the card back and shows the error", async ({
    page,
    request,
    expectFailedResponses,
  }) => {
    expectFailedResponses(409);
    const [deal] = await stageDeals(request, "new");
    const order = await stageDeals(request, "new");
    await page.route("**/api/deals/*/move", (route) =>
      route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Another change got there first" }),
      }),
    );
    await page.goto("/pipeline");
    await drag(page, boardCard(page, deal.id), region(page, "Qualified"), "top");
    await expectToast(page, "Another change got there first");
    await expect.poll(() => boardOrder(page, "New")).toEqual(order.map((d) => d.id));
    await expect(region(page, "Qualified").locator(`[data-deal-id="${deal.id}"]`)).toHaveCount(0);
  });

  test("two quick drags in a row, the second before the first is saved: both stick, in order", async ({
    page,
    request,
  }) => {
    const [a, b] = await stageDeals(request, "new");
    const seen: string[] = [];
    await page.route("**/api/deals/*/move", async (route) => {
      seen.push(route.request().url().split("/").at(-2)!);
      if (seen.length === 1) await new Promise((r) => setTimeout(r, 700)); // the first is slow
      await route.continue();
    });
    await page.goto("/pipeline");
    await drag(page, boardCard(page, a.id), region(page, "Qualified"), "top");
    await drag(page, boardCard(page, b.id), region(page, "Proposal"), "top");
    await expect(region(page, "Qualified").locator(`[data-deal-id="${a.id}"]`)).toBeVisible();
    await expect(region(page, "Proposal").locator(`[data-deal-id="${b.id}"]`)).toBeVisible();
    await expect
      .poll(async () => [(await getDeal(request, a.id)).stage, (await getDeal(request, b.id)).stage])
      .toEqual(["qualified", "proposal"]);
    expect(seen).toEqual([String(a.id), String(b.id)]);
    await expect(region(page, "Qualified").locator(`[data-deal-id="${a.id}"]`)).toBeVisible(); // no snap back after the refetch
    await page.reload();
    await expect(region(page, "Qualified").locator(`[data-deal-id="${a.id}"]`)).toBeVisible();
    await expect(region(page, "Proposal").locator(`[data-deal-id="${b.id}"]`)).toBeVisible();
  });

  test("with the keyboard: pick up, arrow across, drop, and Escape puts it back", async ({ page, request }) => {
    const [deal] = await stageDeals(request, "new");
    await page.goto("/pipeline");
    const card = boardCard(page, deal.id);
    await card.focus();
    await key(page, "Space");
    await key(page, "ArrowRight");
    await key(page, "Escape");
    await expect(region(page, "New").locator(`[data-deal-id="${deal.id}"]`)).toBeVisible();
    expect((await getDeal(request, deal.id)).stage).toBe("new");

    await card.focus();
    await key(page, "Space");
    await key(page, "ArrowRight");
    await key(page, "Space");
    await expect(region(page, "Qualified").locator(`[data-deal-id="${deal.id}"]`)).toBeVisible();
    await expect.poll(async () => (await getDeal(request, deal.id)).stage).toBe("qualified");

    // and down within the column
    const column = await boardOrder(page, "Qualified");
    const first = column[0];
    await boardCard(page, first).focus();
    await key(page, "Space");
    await key(page, "ArrowDown");
    await key(page, "Space");
    await expect.poll(() => boardOrder(page, "Qualified")).toEqual([column[1], column[0], ...column.slice(2)]);
  });
});

test.describe("other ways to change a stage", () => {
  test("the deal page's stage selector moves a deal the way a drag does, to the top of its column", async ({
    page,
    request,
  }) => {
    const [deal] = await stageDeals(request, "new");
    await page.goto(`/deals/${deal.id}`);
    await page.getByLabel("Stage", { exact: true }).selectOption("negotiation");
    await expect.poll(async () => (await getDeal(request, deal.id)).stage).toBe("negotiation");
    expect((await getDeal(request, deal.id)).probability).toBe(75);
    await page.goto("/pipeline");
    expect((await boardOrder(page, "Negotiation"))[0]).toBe(deal.id);
  });

  test("reopening a won deal keeps its close date and clears any lost reason", async ({ page, request }) => {
    const lost = (await stageDeals(request, "lost")).find((d) => d.lost_reason && d.close_date >= "2026-09-27")!;
    await page.goto(`/deals/${lost.id}`);
    await page.getByLabel("Stage", { exact: true }).selectOption("qualified");
    await expect.poll(async () => (await getDeal(request, lost.id)).stage).toBe("qualified");
    expect(await getDeal(request, lost.id)).toMatchObject({
      lost_reason: null,
      close_date: lost.close_date,
      probability: 25,
    });
    await page.goto("/pipeline");
    expect((await boardOrder(page, "Qualified"))[0]).toBe(lost.id);
  });

  test("the edit form: Won fills in today's date", async ({ page, request }) => {
    const [deal] = await stageDeals(request, "negotiation");
    await page.goto(`/deals/${deal.id}`);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await dialog(page).getByLabel("Stage").selectOption("won");
    await expect(dialog(page).getByLabel("Close date")).toHaveValue(TODAY);
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Deal saved");
    expect(await getDeal(request, deal.id)).toMatchObject({ stage: "won", close_date: TODAY });
  });

  test("the edit form: Lost asks for the reason, Cancel leaves the form open with the stage unchanged", async ({
    page,
    request,
  }) => {
    const [deal] = await stageDeals(request, "negotiation");
    await page.goto(`/deals/${deal.id}`);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await dialog(page).getByLabel("Stage").selectOption("lost");
    await page.getByRole("dialog", { name: "Mark as lost" }).getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog", { name: /Edit deal/ })).toBeVisible();
    await expect(dialog(page).getByLabel("Stage")).toHaveValue("negotiation");

    await dialog(page).getByLabel("Stage").selectOption("lost");
    await page
      .getByRole("dialog", { name: "Mark as lost" })
      .getByLabel(/Why was it lost/)
      .fill("Chose a competitor");
    await page.getByRole("dialog", { name: "Mark as lost" }).getByRole("button", { name: "Mark as lost" }).click();
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Deal saved");
    await expect(page.getByText("Chose a competitor").first()).toBeVisible();
    expect(await getDeal(request, deal.id)).toMatchObject({ stage: "lost", lost_reason: "Chose a competitor" });

    // Later, the reason can be changed in the form.
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(dialog(page).getByLabel("Lost reason")).toHaveValue("Chose a competitor");
    await dialog(page).getByLabel("Lost reason").fill("Budget moved to next year");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Deal saved");
    await expect(page.getByText("Budget moved to next year").first()).toBeVisible();
    expect(await getDeal(request, deal.id)).toMatchObject({ stage: "lost", lost_reason: "Budget moved to next year" });
  });
});

test.describe("adding deals", () => {
  test("Add deal on a column starts at that stage, with its probability and a close date 30 days out, at the top", async ({
    page,
    request,
  }) => {
    const org = (await apiGet(request, "/organizations"))[0];
    const contact =
      (await apiGet(request, "/contacts")).find((c) => c.organization_id === org.id) ??
      (await apiGet(request, "/contacts"))[0];
    await page.goto("/pipeline");
    await page.getByRole("button", { name: "Add deal to Proposal" }).click();
    const form = dialog(page);
    await expect(form.getByLabel("Stage")).toHaveValue("proposal");
    await expect(form.getByLabel("Probability")).toHaveValue("50");
    await expect(form.getByLabel("Close date")).toHaveValue("2027-01-25");
    await form.getByLabel("Name").fill("Board-made deal");
    await form.getByLabel("Organization").selectOption(String(org.id));
    await form.getByLabel("Main contact").selectOption(String(contact.id));
    await form.getByLabel("Value (USD)").fill("33000");
    await form.getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Deal saved");
    await expect(region(page, "Proposal").locator("[data-deal-id]").first()).toContainText("Board-made deal");
    await page.reload();
    await expect(region(page, "Proposal").locator("[data-deal-id]").first()).toContainText("Board-made deal");
  });

  test("a deal made on the Deals page also goes to the top of its column", async ({ page, request }) => {
    const org = (await apiGet(request, "/organizations"))[0];
    const contact = (await apiGet(request, "/contacts"))[0];
    const made = await apiCreate(request, "/deals", {
      name: "Made elsewhere",
      organization_id: org.id,
      contact_id: contact.id,
      stage: "qualified",
      value: 5000,
      probability: 25,
      close_date: "2027-02-01",
    });
    await page.goto("/pipeline");
    expect((await boardOrder(page, "Qualified"))[0]).toBe(made.id);
  });
});
