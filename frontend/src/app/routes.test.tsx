import { screen, waitFor } from "@testing-library/react";

import { mockApi, renderScreen } from "../test-utils";
import { AppRoutes } from "./routes";

const LISTS = {
  "GET /api/organizations": [],
  "GET /api/contacts": [],
  "GET /api/deals": [],
};

test.each([
  ["/organizations", "Organizations"],
  ["/contacts", "Contacts"],
  ["/deals", "Deals"],
  ["/pipeline", "Pipeline"],
])("%s shows the %s screen under the top bar", async (route, title) => {
  mockApi(LISTS);
  renderScreen(<AppRoutes />, { route });
  expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
  expect(screen.getByRole("navigation", { name: "Sections" })).toBeInTheDocument();
  expect(screen.getByRole("main")).toContainElement(screen.getByRole("heading", { level: 1, name: title }));
});

test("the home address shows the dashboard", async () => {
  const calls = mockApi({});
  renderScreen(<AppRoutes />, { route: "/" });
  expect(await screen.findByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();
  await waitFor(() => expect(calls.map((c) => c.path)).toContain("/api/dashboard"));
});

test.each([
  ["/organizations/7", "/api/organizations/7"],
  ["/contacts/8", "/api/contacts/8"],
  ["/deals/9", "/api/deals/9"],
])("%s opens that record's page", async (route, path) => {
  const calls = mockApi({});
  renderScreen(<AppRoutes />, { route });
  await waitFor(() => expect(calls.map((c) => c.path)).toContain(path));
});

test("an unknown address shows Page not found inside the app's frame", () => {
  mockApi({});
  renderScreen(<AppRoutes />, { route: "/nowhere/at/all" });
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Accountable home" })).toBeInTheDocument();
});
