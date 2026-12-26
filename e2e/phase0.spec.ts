import { expect, test } from "@playwright/test";

test("the placeholder page loads with a clean console", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(String(e)));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Accountable" })).toBeVisible();
  const health = await page.evaluate(() => fetch("/api/health").then((r) => r.json()));
  expect(health.status).toBe("ok");
  expect(problems).toEqual([]);
});
