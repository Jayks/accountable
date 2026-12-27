import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mockApi, renderScreen } from "../test-utils";
import { TopBar } from "./TopBar";

const tabs = () => within(screen.getByRole("navigation", { name: "Sections" }));

test("the top bar links to every section, the home page and the search", () => {
  mockApi({});
  renderScreen(<TopBar />);
  expect(screen.getByRole("link", { name: "Accountable home" })).toHaveAttribute("href", "/");
  expect(
    tabs()
      .getAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")]),
  ).toEqual([
    ["Dashboard", "/"],
    ["Organizations", "/organizations"],
    ["Contacts", "/contacts"],
    ["Deals", "/deals"],
    ["Pipeline", "/pipeline"],
  ]);
  expect(screen.getByRole("searchbox", { name: "Search organizations, contacts and deals" })).toBeInTheDocument();
});

test("the current section's tab is marked, including on a record inside it", () => {
  mockApi({});
  renderScreen(<TopBar />, { route: "/contacts/4" });
  expect(tabs().getByRole("link", { name: "Contacts" })).toHaveAttribute("aria-current", "page");
  expect(tabs().getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
});

test("Dashboard is marked only on the home page", () => {
  mockApi({});
  renderScreen(<TopBar />, { route: "/" });
  expect(tabs().getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  expect(tabs().getByRole("link", { name: "Deals" })).not.toHaveAttribute("aria-current");
});

test("choosing a tab moves the mark to it", async () => {
  mockApi({});
  renderScreen(<TopBar />, { route: "/" });
  await userEvent.click(tabs().getByRole("link", { name: "Pipeline" }));
  expect(tabs().getByRole("link", { name: "Pipeline" })).toHaveAttribute("aria-current", "page");
  expect(tabs().getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
});
