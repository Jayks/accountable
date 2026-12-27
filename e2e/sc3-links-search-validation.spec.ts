import { test, expect } from "./fixtures";
import { apiCreate, apiGet, apiSend, dialog, expectToast, tableRow } from "./helpers";

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

test.describe("organization page", () => {
  test("details, open figures, linked lists, timeline, and a refresh and back button keep it", async ({
    page,
    request,
  }) => {
    const orgs = await apiGet(request, "/organizations");
    const target = orgs.find((o) => o.contact_count >= 2 && o.open_deal_count >= 1);
    const detail = await apiGet(request, `/organizations/${target.id}`);
    const timeline = await apiGet(request, `/organizations/${target.id}/timeline`);

    await page.goto("/organizations");
    await page.getByRole("link", { name: target.name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/organizations/${target.id}$`));
    await expect(page.getByRole("heading", { name: target.name, level: 1 })).toBeVisible();
    await expect(page.getByText(money(detail.open_value)).first()).toBeVisible();
    await expect(page.getByText(money(detail.open_expected)).first()).toBeVisible();

    // website opens in a new tab
    const site = page.getByRole("link", { name: target.website.replace("https://", "") });
    await expect(site).toHaveAttribute("target", "_blank");

    for (const c of detail.contacts)
      await expect(page.getByRole("link", { name: c.name, exact: true }).first()).toBeVisible();
    for (const d of detail.deals)
      await expect(page.getByRole("link", { name: d.name, exact: true }).first()).toBeVisible();

    // combined timeline: every activity once, plus stage changes
    const entries = page.getByRole("list").last().getByRole("listitem");
    await expect(entries).toHaveCount(timeline.length);

    // survives a refresh, and back returns to it
    await page.reload();
    await expect(page.getByRole("heading", { name: target.name, level: 1 })).toBeVisible();
    await page.getByRole("link", { name: detail.contacts[0].name, exact: true }).first().click();
    await expect(page).toHaveURL(/\/contacts\/\d+$/);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/organizations/${target.id}$`));
    await expect(page.getByRole("heading", { name: target.name, level: 1 })).toBeVisible();
  });

  test("New contact and New deal fill in the organization", async ({ page, request }) => {
    const target = (await apiGet(request, "/organizations"))[0];
    await page.goto(`/organizations/${target.id}`);
    await page.getByRole("button", { name: "New contact" }).click();
    await expect(dialog(page).getByLabel("Organization")).toHaveValue(String(target.id));
    await dialog(page).getByLabel("Name").fill("Page Contact");
    await dialog(page).getByLabel("Email").fill("page.contact@example.com");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Contact saved");
    await expect(page.getByRole("link", { name: "Page Contact" })).toBeVisible();

    await page.getByRole("button", { name: "New deal" }).click();
    await expect(dialog(page).getByLabel("Organization")).toHaveValue(String(target.id));
    await dialog(page).getByLabel("Name").fill("Page Deal");
    await dialog(page).getByLabel("Main contact").selectOption({ label: "Page Contact" });
    await dialog(page).getByLabel("Value (USD)").fill("12000");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Deal saved");
    await expect(page.getByRole("link", { name: "Page Deal" })).toBeVisible();
  });

  test("Edit changes the page, and Delete returns to the table", async ({ page, request }) => {
    const org = await apiCreate(request, "/organizations", { name: "Short Lived Co" });
    await page.goto(`/organizations/${org.id}`);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await dialog(page).getByLabel("Name").fill("Short Lived Renamed");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Short Lived Renamed", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog(page).getByRole("heading", { name: "Delete Short Lived Renamed?" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL(/\/organizations$/);
    await expectToast(page, "Organization deleted");
    await expect(tableRow(page, "Short Lived Renamed")).toHaveCount(0);
  });
});

test.describe("contact page", () => {
  test("shows the contact, a mailto link, the organization link and their deals", async ({ page, request }) => {
    const contacts = await apiGet(request, "/contacts");
    const target = contacts.find((c) => c.organization_id);
    const detail = await apiGet(request, `/contacts/${target.id}`);
    await page.goto(`/contacts/${target.id}`);
    await expect(page.getByRole("heading", { name: target.name, level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: target.email })).toHaveAttribute("href", `mailto:${target.email}`);
    await expect(page.getByRole("link", { name: target.organization_name, exact: true }).first()).toHaveAttribute(
      "href",
      `/organizations/${target.organization_id}`,
    );
    for (const d of detail.deals) await expect(page.getByRole("link", { name: d.name })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log activity" })).toBeVisible();
  });

  test("a contact with no organization shows the gap, and the full edit needs it filled", async ({ page, request }) => {
    const target = (await apiGet(request, "/contacts")).find((c) => c.organization_id === null);
    await page.goto(`/contacts/${target.id}`);
    await expect(page.getByText("No organization")).toBeVisible();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(dialog(page)).toContainText("No organization. Choose one to save.");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(dialog(page).getByRole("alert")).toContainText("This field is required");
    const org = (await apiGet(request, "/organizations"))[0];
    await dialog(page).getByLabel("Organization").selectOption({ label: org.name });
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expectToast(page, "Contact saved");
    await expect(page.getByRole("link", { name: org.name, exact: true }).first()).toBeVisible();
  });

  test("Delete returns to the contacts table with no error", async ({ page, request }) => {
    const target = (await apiGet(request, "/contacts"))[0];
    await page.goto(`/contacts/${target.id}`);
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL(/\/contacts$/);
    await expect(tableRow(page, target.name)).toHaveCount(0);
  });
});

test.describe("deal page", () => {
  test("an open deal shows 'Expected close', and a late one the Late badge", async ({ page, request }) => {
    const deals = await apiGet(request, "/deals");
    const late = deals.find((d) => d.late);
    await page.goto(`/deals/${late.id}`);
    await expect(page.getByRole("heading", { name: late.name, level: 1 })).toBeVisible();
    await expect(page.getByText("Expected close")).toBeVisible();
    await expect(page.getByText("Late", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(money(late.value)).first()).toBeVisible();
    await expect(page.getByText(`${late.probability}%`).first()).toBeVisible();
    await expect(page.getByText(money(late.expected_revenue)).first()).toBeVisible();
    await expect(page.getByRole("link", { name: late.organization_name, exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: late.contact_name, exact: true }).first()).toBeVisible();
  });

  test("a closed deal shows 'Closed', and a lost deal its reason", async ({ page, request }) => {
    const deals = await apiGet(request, "/deals");
    const won = deals.find((d) => d.stage === "won");
    const lost = deals.find((d) => d.stage === "lost" && d.lost_reason);
    await page.goto(`/deals/${won.id}`);
    await expect(page.getByText("Closed", { exact: true })).toBeVisible();
    await expect(page.getByText("Expected close")).toHaveCount(0);
    await expect(page.getByText("Late", { exact: true })).toHaveCount(0);
    await page.goto(`/deals/${lost.id}`);
    await expect(page.getByText(lost.lost_reason).first()).toBeVisible();
  });

  test("Edit changes the deal, and Delete returns to the deals table", async ({ page, request }) => {
    const deal = (await apiGet(request, "/deals"))[0];
    await page.goto(`/deals/${deal.id}`);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await dialog(page).getByLabel("Value (USD)").fill("77000");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("$77,000").first()).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await dialog(page).getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL(/\/deals$/);
    await expect(page.getByRole("heading", { name: "Deals", level: 1 })).toBeVisible();
  });

  test("a deal with gaps still takes quick changes, but the full form needs them filled", async ({ page, request }) => {
    const deal = (await apiGet(request, "/deals")).find((d) => d.stage === "new" && d.organization_id);
    await apiSend(request, "delete", `/organizations/${deal.organization_id}`);
    await apiSend(request, "delete", `/contacts/${deal.contact_id}`);
    await page.goto(`/deals/${deal.id}`);
    await expect(page.getByText("No organization")).toBeVisible();
    await expect(page.getByText("No main contact")).toBeVisible();
    // quick change: the stage selector works
    await page.getByLabel("Stage", { exact: true }).selectOption("qualified");
    await expectToast(page, "Deal moved to Qualified");
    await expect(page.getByLabel("Stage", { exact: true })).toHaveValue("qualified");
    // the full form cannot be saved until the gaps are filled
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(dialog(page).getByRole("alert")).toHaveCount(2);
  });
});

test.describe("global search", () => {
  test("finds each kind with its context, opens the result and clears the box", async ({ page, request }) => {
    const org = (await apiGet(request, "/organizations")).find((o) => o.industry);
    const contact = (await apiGet(request, "/contacts")).find((c) => c.organization_name);
    const deal = (await apiGet(request, "/deals"))[0];
    const box = page.getByRole("searchbox", { name: /Search organizations, contacts and deals/ });
    await page.goto("/");

    await box.fill(org.name.slice(1, 6).toUpperCase());
    const results = page.getByLabel("Search results");
    await expect(results.getByRole("link", { name: new RegExp(org.name) })).toBeVisible();
    await expect(results.getByRole("link", { name: new RegExp(org.industry) }).first()).toBeVisible();
    await results
      .getByRole("link", { name: new RegExp(org.name) })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`/organizations/${org.id}$`));
    await expect(box).toHaveValue("");

    await box.fill(contact.name.split(" ")[1]);
    const contactLink = results.getByRole("link", {
      name: new RegExp(`${contact.name}.*${contact.organization_name}`),
    });
    await expect(contactLink).toBeVisible();
    await contactLink.click();
    await expect(page).toHaveURL(new RegExp(`/contacts/${contact.id}$`));

    await box.fill(deal.name.slice(0, 1));
    await expect(results.getByText("Deals", { exact: true })).toBeVisible();
    await box.fill(deal.name);
    const dealLink = results.getByRole("link", { name: new RegExp(`${deal.name}.*\\$`) }).first();
    await expect(dealLink).toBeVisible();
    await dealLink.click();
    await expect(page).toHaveURL(/\/deals\/\d+$/);
    await expect(box).toHaveValue("");
  });

  test("says 'No matches' when nothing matches, and shows at most five of a kind", async ({ page }) => {
    const box = page.getByRole("searchbox", { name: /Search organizations, contacts and deals/ });
    await page.goto("/");
    await box.fill("zzzzqqq");
    await expect(page.getByLabel("Search results").getByText("No matches")).toBeVisible();
    await box.fill("a");
    await expect(page.getByLabel("Search results").getByRole("link").first()).toBeVisible();
    for (const group of ["Organizations", "Contacts", "Deals"]) {
      expect(
        await page.getByLabel("Search results").getByRole("region", { name: group }).getByRole("link").count(),
      ).toBeLessThanOrEqual(5);
    }
    await box.press("Escape");
    await expect(page.getByLabel("Search results")).toHaveCount(0);
  });
});

test.describe("validation", () => {
  test("each required field, and bad email, website and phone, are explained next to the field", async ({ page }) => {
    await page.goto("/organizations");
    await page.getByRole("button", { name: "New organization" }).click();
    await dialog(page).getByLabel("Website").fill("not a website");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(dialog(page)).toContainText("This field is required");
    await expect(dialog(page)).toContainText("Enter a website such as acme.com");
    await dialog(page).getByRole("button", { name: "Cancel" }).click();

    await page.goto("/contacts");
    await page.getByRole("button", { name: "New contact" }).click();
    await dialog(page).getByLabel("Email").fill("nope");
    await dialog(page).getByLabel("Phone").fill("12");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    for (const message of [
      "This field is required",
      "Enter an email address",
      "Enter a phone number with 7 to 20 digits",
    ]) {
      await expect(dialog(page)).toContainText(message);
    }
    await expect(dialog(page).getByRole("alert")).toHaveCount(4); // name, email, organization, phone

    await page.goto("/deals");
    await page.getByRole("button", { name: "New deal" }).click();
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(dialog(page).getByRole("alert")).toHaveCount(4); // name, organization, contact, value
  });

  test("a server-side error is shown next to the field", async ({ page, expectFailedResponses }) => {
    expectFailedResponses(422);
    await page.route("**/api/organizations", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await route.fulfill({
        status: 422,
        contentType: "application/json",
        body: JSON.stringify({ detail: [{ loc: ["body", "name"], msg: "That name is taken", type: "value_error" }] }),
      });
    });
    await page.goto("/organizations");
    await page.getByRole("button", { name: "New organization" }).click();
    await dialog(page).getByLabel("Name").fill("Whatever");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(dialog(page)).toContainText("That name is taken");
  });
});
