import { mkdirSync } from "node:fs";

import type { APIRequestContext } from "@playwright/test";

import { test, expect } from "./fixtures";
import { apiGet, boardCard, boardOrder, dialog, region, stageDeals } from "./helpers";

const SHOTS = "test-results/screens";

async function screens(request: APIRequestContext) {
  const [org] = await apiGet(request, "/organizations");
  const [contact] = await apiGet(request, "/contacts");
  const [deal] = await apiGet(request, "/deals");
  return [
    ["dashboard", "/"],
    ["organizations", "/organizations"],
    ["contacts", "/contacts"],
    ["deals", "/deals"],
    ["pipeline", "/pipeline"],
    ["organization", `/organizations/${org.id}`],
    ["contact", `/contacts/${contact.id}`],
    ["deal", `/deals/${deal.id}`],
  ] as const;
}

test("no screen scrolls sideways at 1280px or 1024px, and each is saved as a screenshot", async ({ page, request }) => {
  mkdirSync(SHOTS, { recursive: true });
  const all = await screens(request);
  for (const width of [1280, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, path] of all) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForTimeout(250); // charts and fonts settle
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${name} at ${width}px`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: true });
    }
  }
});

test("the brand fonts come from the app itself", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Good");
  await expect(page.locator(".mono").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")),
  );
  for (const family of ["Instrument Sans", "Instrument Serif", "JetBrains Mono"])
    expect(loaded, family).toContain(family);
});

test("every screen loads within a second after a warm-up visit", async ({ page, request }) => {
  const all = await screens(request);
  for (const [, path] of all) await page.goto(path); // warm-up
  for (const [name, path] of all) {
    // "networkidle" waits for 500ms with no requests, so the clock stops at the last response, not when it returns.
    let lastResponse = 0;
    const onFinished = () => (lastResponse = Date.now());
    page.on("requestfinished", onFinished);
    const started = Date.now();
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const headingShown = Date.now();
    await page.waitForLoadState("networkidle");
    page.off("requestfinished", onFinished);
    expect(Math.max(headingShown, lastResponse) - started, name).toBeLessThan(1000);
  }
});

test("keyboard: tab through the shell, a table and a form dialog; focus is visible; Escape closes", async ({
  page,
}) => {
  await page.goto("/organizations");
  await expect(page.getByRole("heading", { name: "Organizations", level: 1 })).toBeVisible();
  const focused = () =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const shows = (node: Element) => {
        const style = getComputedStyle(node);
        return style.boxShadow !== "none" || (style.outlineStyle !== "none" && style.outlineWidth !== "0px");
      };
      // a field may draw its ring on the wrapper around it
      return {
        tag: el.tagName,
        label: el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 30),
        ring: shows(el) || (!!el.parentElement && shows(el.parentElement)),
      };
    });
  const seen: string[] = [];
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press("Tab");
    const f = await focused();
    expect(f, `tab stop ${i}`).not.toBeNull();
    expect(f!.ring, `focus ring on ${f!.label}`).toBe(true);
    seen.push(f!.label ?? "");
  }
  expect(seen.join("|")).toContain("Dashboard");
  expect(seen.join("|")).toContain("Pipeline");

  await page.getByRole("button", { name: "New organization" }).focus();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByLabel("Name")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New organization" })).toBeFocused(); // focus returns
});

test("keyboard on the board: pick up, move across and within a column, drop, reload; Escape puts it back", async ({
  page,
  request,
}) => {
  const [deal] = await stageDeals(request, "new");
  await page.goto("/pipeline");
  const press = async (k: string) => {
    await page.keyboard.press(k);
    await page.waitForTimeout(120);
  };
  await boardCard(page, deal.id).focus();
  await press("Space");
  await press("ArrowRight");
  await press("Escape");
  await expect(region(page, "New").locator(`[data-deal-id="${deal.id}"]`)).toBeVisible();

  await boardCard(page, deal.id).focus();
  await press("Space");
  await press("ArrowRight");
  await press("Space");
  await expect(region(page, "Qualified").locator(`[data-deal-id="${deal.id}"]`)).toBeVisible();
  const column = await boardOrder(page, "Qualified");
  await boardCard(page, column[0]).focus();
  await press("Space");
  await press("ArrowDown");
  await press("Space");
  const expected = await boardOrder(page, "Qualified");
  expect(expected.indexOf(column[0])).toBe(1);
  await expect.poll(async () => (await stageDeals(request, "qualified")).map((d) => d.id)).toEqual(expected);
  await page.reload();
  expect(await boardOrder(page, "Qualified")).toEqual(expected);
});

test("keyboard on the board: Enter on a card's deal name opens the deal instead of picking the card up (R7.2)", async ({
  page,
  request,
}) => {
  const [deal] = await stageDeals(request, "new");
  await page.goto("/pipeline");
  await boardCard(page, deal.id).getByRole("link", { name: deal.name }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`));
});
