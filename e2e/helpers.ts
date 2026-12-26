import { expect, type Page } from "@playwright/test";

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
