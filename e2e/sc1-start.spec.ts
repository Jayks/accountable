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
  const paths: Record<string, string> = { Organizations: "/organizations", Contacts: "/contacts", Deals: "/deals", Pipeline: "/pipeline", Dashboard: "/" };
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
