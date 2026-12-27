import { test, expect } from "./fixtures";
import { SECTIONS, expectActiveTab, openSection } from "./helpers";

test("the app opens on the dashboard with the top bar", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Accountable home" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Sections" });
  await expect(nav.getByRole("link")).toHaveText([...SECTIONS]);
  await expect(page.getByRole("searchbox", { name: /Search organizations, contacts and deals/ })).toBeVisible();
  await expectActiveTab(page, "Dashboard");
});

test("every tab routes and marks itself active", async ({ page }) => {
  await page.goto("/");
  const paths: Record<string, string> = {
    Organizations: "/organizations",
    Contacts: "/contacts",
    Deals: "/deals",
    Pipeline: "/pipeline",
    Dashboard: "/",
  };
  for (const section of SECTIONS) {
    await openSection(page, section);
    await expect(page).toHaveURL(new RegExp(`${paths[section]}$`));
    await expectActiveTab(page, section);
  }
});

test("an unknown address shows the not-found page", async ({ page }) => {
  await page.goto("/nothing-here");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the dashboard" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("a record address that can't name a record says it doesn't exist", async ({ page, expectFailedResponses }) => {
  expectFailedResponses(404); // only for /organizations/99999: the other two never reach the API
  for (const [path, kind] of [
    ["/contacts/abc", "contact"],
    ["/deals/1.5", "deal"],
    ["/organizations/99999", "organization"],
  ]) {
    await page.goto(path);
    await expect(page.getByText(`That ${kind} doesn't exist.`)).toBeVisible();
  }
});

test("every tab shows sample data, and the board has its five columns", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Good");
  await expect(page.getByRole("region", { name: "Open pipeline" })).toContainText("open deals");
  await openSection(page, "Organizations");
  await expect(page.getByRole("row")).toHaveCount(17);
  await openSection(page, "Contacts");
  await expect(page.getByRole("row")).toHaveCount(51);
  await openSection(page, "Deals");
  await expect(page.getByRole("row").nth(1)).toBeVisible();
  await openSection(page, "Pipeline");
  for (const name of ["New", "Qualified", "Proposal", "Negotiation", "Closed"])
    await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
});
