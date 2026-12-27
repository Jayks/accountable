import { test, expect } from "./fixtures";
import {
  apiGet,
  apiSend,
  dialog,
  expectToast,
  firstColumn,
  openSection,
  rowAction,
  runSeed,
  tableRow,
  type Contact,
  type DeletePreview,
} from "./helpers";

const norm = (s: string) => s.toLowerCase();

test.describe("organizations", () => {
  test("columns, default sort, count, and a row opens its page", async ({ page, request }) => {
    const orgs = await apiGet(request, "/organizations");
    await page.goto("/");
    await openSection(page, "Organizations");
    await expect(page.getByRole("heading", { name: "Organizations" })).toBeVisible();
    const headers = page.getByRole("columnheader");
    for (const name of ["Name", "Industry", "Website", "Contacts", "Open deals", "Open value"]) {
      await expect(headers.filter({ hasText: name })).toBeVisible();
    }
    await expect(page.getByText(`${orgs.length} organizations`)).toBeVisible();
    const expected = orgs.map((o) => o.name).sort((a: string, b: string) => norm(a).localeCompare(norm(b)));
    expect(await firstColumn(page)).toEqual(expected);
    await expect(headers.filter({ hasText: "Name" })).toHaveAttribute("aria-sort", "ascending");
    // money in $48,500 form
    const first = orgs.find((o) => o.name === expected[0]);
    await expect(tableRow(page, expected[0])).toContainText(`$${first.open_value.toLocaleString("en-US")}`);
    // clicking anywhere else on the row opens the record's URL
    await tableRow(page, expected[0]).locator("td").nth(1).click();
    await expect(page).toHaveURL(new RegExp(`/organizations/${first.id}$`));
  });

  test("create, find, sort, edit and delete, with every change surviving a reload", async ({ page, request }) => {
    const before = (await apiGet(request, "/organizations")).length;
    await page.goto("/organizations");
    await page.getByRole("button", { name: "New organization" }).click();
    await dialog(page).getByLabel("Name").fill("Zenith Test Co");
    await dialog(page).getByLabel("Website").fill("zenith.example.com");
    await dialog(page).getByLabel("Industry").fill("Aerospace");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Organization saved");
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByText(`${before + 1} organizations`)).toBeVisible();

    // find by search, and the state survives a reload
    await page.getByRole("searchbox", { name: "Search organizations", exact: true }).fill("ZENITH");
    await expect(page.getByText(`1 of ${before + 1} organizations`)).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/q=ZENITH/);
    await expect(tableRow(page, "Zenith Test Co")).toBeVisible();
    await expect(tableRow(page, "zenith.example.com")).toBeVisible();

    // edit
    await rowAction(tableRow(page, "Zenith Test Co"), "Edit");
    await expect(dialog(page).getByRole("heading", { name: "Edit organization" })).toBeVisible();
    await dialog(page).getByLabel("Name").fill("Zenith Renamed");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Organization saved");
    await page.reload();
    await page.getByRole("searchbox", { name: "Search organizations", exact: true }).fill("renamed");
    await expect(tableRow(page, "Zenith Renamed")).toBeVisible();

    // no results
    await page.getByRole("searchbox", { name: "Search organizations", exact: true }).fill("qqqqqq");
    await expect(page.getByText("No organizations match “qqqqqq”.")).toBeVisible();
    await page.getByRole("searchbox", { name: "Search organizations", exact: true }).fill("renamed");

    // delete asks first and says what happens
    await rowAction(tableRow(page, "Zenith Renamed"), "Delete");
    await expect(dialog(page).getByRole("heading", { name: "Delete Zenith Renamed?" })).toBeVisible();
    await expect(dialog(page)).toContainText("This can't be undone.");
    await expect(dialog(page)).not.toContainText("left with no organization");
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expectToast(page, "Organization deleted");
    await page.reload();
    await page.getByRole("searchbox", { name: "Search organizations", exact: true }).fill("zenith");
    await expect(page.getByText("No organizations match “zenith”.")).toBeVisible();
  });

  test("sorting by a column works both ways and survives a reload", async ({ page, request }) => {
    const orgs = await apiGet(request, "/organizations");
    await page.goto("/organizations");
    const header = page.getByRole("columnheader").filter({ hasText: "Open value" });
    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", "ascending");
    const asc = [...orgs]
      .sort((a, b) => a.open_value - b.open_value)
      .map((o) => `$${o.open_value.toLocaleString("en-US")}`);
    const values = async () => await page.locator("tbody tr td:nth-child(6)").allInnerTexts();
    expect(await values()).toEqual(asc);
    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    expect(await values()).toEqual([...asc].reverse());
    await page.reload();
    await expect(page).toHaveURL(/sort=-open_value/);
    await expect(page.getByRole("columnheader").filter({ hasText: "Open value" })).toHaveAttribute(
      "aria-sort",
      "descending",
    );
  });

  test("the delete dialog's lines and counts match the linked records", async ({ page, request }) => {
    const orgs = await apiGet(request, "/organizations");
    const target = orgs.find((o) => o.contact_count > 0 && o.open_deal_count > 0);
    const preview = await apiGet(request, `/organizations/${target.id}/delete-preview`);
    await page.goto("/organizations");
    await rowAction(tableRow(page, target.name), "Delete");
    await expect(dialog(page)).toContainText(
      `${preview.contacts} contact${preview.contacts === 1 ? "" : "s"} and ${preview.deals} deal${preview.deals === 1 ? "" : "s"} will be left with no organization.`,
    );
    await dialog(page).getByRole("button", { name: "Cancel" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(tableRow(page, target.name)).toBeVisible();
  });
});

test.describe("contacts", () => {
  test("columns, default sort, status filter with counts, and combined search", async ({ page, request }) => {
    const contacts = await apiGet(request, "/contacts");
    await page.goto("/");
    await openSection(page, "Contacts");
    for (const name of ["Name", "Organization", "Job title", "Email", "Phone", "Status"]) {
      await expect(page.getByRole("columnheader").filter({ hasText: name })).toBeVisible();
    }
    await expect(page.getByText(`${contacts.length} contacts`)).toBeVisible();
    expect(await firstColumn(page)).toEqual(
      contacts.map((c) => c.name).sort((a: string, b: string) => norm(a).localeCompare(norm(b))),
    );

    const leads = contacts.filter((c) => c.status === "lead");
    await expect(page.getByRole("button", { name: `Lead ${leads.length}` })).toBeVisible();
    await page.getByRole("button", { name: `Lead ${leads.length}` }).click();
    await expect(page.getByText(`${leads.length} of ${contacts.length} contacts`)).toBeVisible();
    await expect(page).toHaveURL(/status=lead/);

    const word = leads[0].name.split(" ")[0];
    await page.getByRole("searchbox", { name: "Search contacts", exact: true }).fill(word);
    const both = leads.filter((c) =>
      norm(
        `${c.name} ${c.organization_name ?? ""} ${c.job_title ?? ""} ${c.email ?? ""} ${c.phone ?? ""} lead`,
      ).includes(norm(word)),
    );
    await expect(page.getByText(`${both.length} of ${contacts.length} contacts`)).toBeVisible();
    await page.reload();
    await expect(page.getByText(`${both.length} of ${contacts.length} contacts`)).toBeVisible();
  });

  test("create, edit and delete a contact, and a contact with no organization shows its gap", async ({
    page,
    request,
  }) => {
    const org = (await apiGet(request, "/organizations"))[0];
    await page.goto("/contacts");
    await page.getByRole("button", { name: "New contact" }).click();
    await dialog(page).getByLabel("Name").fill("Quinn Tester");
    await dialog(page).getByLabel("Email").fill("quinn@tester.example.com");
    await dialog(page).getByLabel("Organization").selectOption({ label: org.name });
    await dialog(page).getByLabel("Job title").fill("Head of Testing");
    await dialog(page).getByLabel("Status").selectOption("customer");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Contact saved");
    await page.reload();
    const row = tableRow(page, "Quinn Tester");
    await expect(row).toContainText(org.name);
    await expect(row).toContainText("Customer");

    await rowAction(row, "Edit");
    await dialog(page).getByLabel("Job title").fill("Chief Tester");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Contact saved");
    await expect(tableRow(page, "Quinn Tester")).toContainText("Chief Tester");

    await rowAction(tableRow(page, "Quinn Tester"), "Delete");
    await expect(dialog(page).getByRole("heading", { name: "Delete Quinn Tester?" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expectToast(page, "Contact deleted");
    await page.reload();
    await expect(tableRow(page, "Quinn Tester")).toHaveCount(0);

    // sample data has contacts with no organization: shown as muted text
    await expect(page.getByText("No organization").first()).toBeVisible();
  });

  test("the contact delete dialog counts deals and orphaned activities", async ({ page, request }) => {
    const contacts = await apiGet(request, "/contacts");
    let target: Contact | undefined;
    let preview: DeletePreview | undefined;
    for (const c of contacts) {
      const p = await apiGet(request, `/contacts/${c.id}/delete-preview`);
      if (p.deals > 0 && p.activities > 0) {
        target = c;
        preview = p;
        break;
      }
    }
    await page.goto("/contacts");
    await rowAction(tableRow(page, target.name), "Delete");
    await expect(dialog(page)).toContainText(
      `${preview.deals} deal${preview.deals === 1 ? "" : "s"} will be left with no main contact.`,
    );
    await expect(dialog(page)).toContainText(
      `${preview.activities} ${preview.activities === 1 ? "activity" : "activities"} will be deleted`,
    );
  });
});

test.describe("deals", () => {
  test("columns, default sort and stage filter, money, and the Late badge", async ({ page, request }) => {
    const deals = await apiGet(request, "/deals");
    const open = deals.filter((d) => !["won", "lost"].includes(d.stage));
    await page.goto("/");
    await openSection(page, "Deals");
    for (const name of [
      "Name",
      "Organization",
      "Main contact",
      "Stage",
      "Value",
      "Probability",
      "Expected revenue",
      "Close date",
    ]) {
      await expect(page.getByRole("columnheader").filter({ hasText: name })).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "All open" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(`${open.length} of ${deals.length} deals`)).toBeVisible();
    await expect(page.getByRole("columnheader").filter({ hasText: "Close date" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    const soonest = [...open].sort((a, b) => a.close_date.localeCompare(b.close_date) || a.id - b.id)[0];
    expect((await firstColumn(page))[0]).toBe(soonest.name);

    const row = tableRow(page, soonest.name);
    await expect(row).toContainText(`$${soonest.value.toLocaleString("en-US")}`);
    await expect(row).toContainText(`${soonest.probability}%`);
    await expect(row).toContainText(`$${soonest.expected_revenue.toLocaleString("en-US")}`);

    const late = open.filter((d) => d.late);
    expect(late.length).toBeGreaterThanOrEqual(4);
    await expect(page.locator("tbody").getByText("Late", { exact: true })).toHaveCount(late.length);

    await page.getByRole("button", { name: "All", exact: true }).click();
    await expect(page.getByText(`${deals.length} deals`)).toBeVisible();
    await page.getByRole("button", { name: "Won", exact: true }).click();
    const won = deals.filter((d) => d.stage === "won");
    await expect(page.getByText(`${won.length} of ${deals.length} deals`)).toBeVisible();
    await expect(page.locator("tbody").getByText("Late", { exact: true })).toHaveCount(0);
    await page.reload();
    await expect(page).toHaveURL(/stage=won/);
    await expect(page.getByText(`${won.length} of ${deals.length} deals`)).toBeVisible();
  });

  test("create a deal with the form's defaults, then edit and delete it", async ({ page, request }) => {
    const orgs = await apiGet(request, "/organizations");
    const contacts = await apiGet(request, "/contacts");
    const org = orgs.find((o) => o.contact_count >= 2);
    const atOrg = contacts.filter((c) => c.organization_id === org.id);
    const stranger = contacts.find((c) => c.organization_id !== org.id && c.organization_id !== null);

    await page.goto("/deals");
    await page.getByRole("button", { name: "New deal" }).click();
    const form = dialog(page);
    await expect(form.getByLabel("Stage")).toHaveValue("new");
    await expect(form.getByLabel("Probability (%)")).toHaveValue("10");
    await expect(form.getByLabel("Close date")).toHaveValue("2027-01-25"); // 30 days after the fixed Dec 26

    // contacts are limited to the chosen organization until "Show all contacts" is on
    await form.getByLabel("Organization").selectOption({ label: org.name });
    const options = form.getByLabel("Main contact").locator("option");
    await expect(options).toHaveCount(atOrg.length + 1);
    await expect(form.getByLabel("Main contact").locator("option", { hasText: stranger.name })).toHaveCount(0);
    await form.getByRole("switch", { name: "Show all contacts" }).check();
    await expect(form.getByLabel("Main contact").locator("option", { hasText: stranger.name })).toHaveCount(1);
    await form.getByRole("switch", { name: "Show all contacts" }).uncheck();

    await form.getByLabel("Name").fill("Test platform rollout");
    await form.getByLabel("Main contact").selectOption({ label: atOrg[0].name });
    await form.getByLabel("Value (USD)").fill("48500");
    await form.getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Deal saved");
    const row = tableRow(page, "Test platform rollout");
    await expect(row).toContainText("$48,500");
    await expect(row).toContainText("10%");

    await rowAction(row, "Edit");
    await dialog(page).getByLabel("Stage").selectOption("negotiation");
    await expect(dialog(page).getByLabel("Probability (%)")).toHaveValue("75");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Deal saved");
    await page.reload();
    await expect(tableRow(page, "Test platform rollout")).toContainText("Negotiation");
    await expect(tableRow(page, "Test platform rollout")).toContainText("75%");

    await rowAction(tableRow(page, "Test platform rollout"), "Delete");
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expectToast(page, "Deal deleted");
    await page.reload();
    await expect(tableRow(page, "Test platform rollout")).toHaveCount(0);
  });

  test("a deal with no organization shows the gap, and saving it needs the gap filled", async ({ page, request }) => {
    const deals = await apiGet(request, "/deals");
    const deal = deals.find((d) => d.organization_id && !["won", "lost"].includes(d.stage));
    await apiSend(request, "delete", `/organizations/${deal.organization_id}`);
    await page.goto("/deals");
    const row = tableRow(page, deal.name);
    await expect(row).toContainText("No organization");
    await rowAction(row, "Edit");
    await expect(dialog(page)).toContainText("No organization. Choose one to save.");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(dialog(page).getByRole("alert")).toContainText("This field is required");
    await expect(dialog(page)).toBeVisible();
  });

  test("a bad value is explained next to the field", async ({ page }) => {
    await page.goto("/deals");
    await page.getByRole("button", { name: "New deal" }).click();
    await dialog(page).getByLabel("Value (USD)").fill("100000001");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(dialog(page)).toContainText("Enter a whole number from 0 to 100,000,000");
    await expect(dialog(page)).toContainText("This field is required");
  });
});

test("running the seed restores the sample data", async ({ page, request }) => {
  const before = await apiGet(request, "/organizations");
  await apiSend(request, "delete", `/organizations/${before[0].id}`);
  await page.goto("/organizations");
  await expect(page.getByText(`${before.length - 1} organizations`)).toBeVisible();
  runSeed();
  await page.reload();
  await expect(page.getByText(`${before.length} organizations`)).toBeVisible();
  await expect(tableRow(page, before[0].name)).toBeVisible();
});
