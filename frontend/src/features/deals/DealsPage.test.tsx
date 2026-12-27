import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mockApi, renderScreen, respond, type Routes } from "../../test-utils";
import type { Deal } from "./api";
import { DealsPage } from "./DealsPage";

const base: Deal = {
  id: 1,
  name: "Acme renewal",
  organization_id: 1,
  organization_name: "Acme",
  contact_id: 10,
  contact_name: "Ann Archer",
  stage: "proposal",
  value: 20000,
  probability: 50,
  expected_revenue: 10000,
  close_date: "2027-02-01",
  lost_reason: null,
  position: 0,
  late: false,
};

const DEALS: Deal[] = [
  base,
  {
    ...base,
    id: 2,
    name: "Globex pilot",
    organization_id: 2,
    organization_name: "Globex",
    contact_id: null,
    contact_name: null,
    stage: "new",
    value: 5000,
    probability: 10,
    expected_revenue: 500,
    close_date: "2026-12-01",
    late: true,
  },
  { ...base, id: 3, name: "Initech won", organization_id: null, organization_name: null, stage: "won" },
  { ...base, id: 4, name: "Umbrella lost", stage: "lost", lost_reason: "Budget" },
];

function showDeals(deals: unknown = DEALS, { route = "/deals", extra = {} }: { route?: string; extra?: Routes } = {}) {
  const calls = mockApi({ "GET /api/deals": deals, "GET /api/organizations": [], "GET /api/contacts": [], ...extra });
  renderScreen(<DealsPage />, { route, path: "/deals" });
  return { calls, user: userEvent.setup() };
}

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);

test("lists open deals by default, soonest close date first", async () => {
  showDeals();
  await screen.findByRole("table");
  expect(names()).toEqual(["Globex pilot", "Acme renewal"]);
  expect(screen.getByRole("button", { name: "All open" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("2 of 4 deals")).toBeInTheDocument();
});

test("each row shows the deal's links, stage, money and late badge", async () => {
  showDeals();
  await screen.findByRole("table");
  const row = screen.getByRole("row", { name: /Globex pilot/ });
  expect(within(row).getByRole("link", { name: "Globex pilot" })).toHaveAttribute("href", "/deals/2");
  expect(within(row).getByRole("link", { name: "Globex" })).toHaveAttribute("href", "/organizations/2");
  expect(within(row).getByText("No main contact")).toBeInTheDocument();
  expect(within(row).getByText("New")).toBeInTheDocument();
  expect(within(row).getByText("$5,000")).toBeInTheDocument();
  expect(within(row).getByText("10%")).toBeInTheDocument();
  expect(within(row).getByText("$500")).toBeInTheDocument();
  expect(within(row).getByText("Late")).toBeInTheDocument();
  const other = screen.getByRole("row", { name: /Acme renewal/ });
  expect(within(other).queryByText("Late")).toBeNull();
  expect(within(other).getByRole("link", { name: "Ann Archer" })).toHaveAttribute("href", "/contacts/10");
});

test("All shows closed deals too", async () => {
  const { user } = showDeals();
  await screen.findByRole("table");
  await user.click(screen.getByRole("button", { name: "All" }));
  expect(names()).toHaveLength(4);
  expect(screen.getByText("4 deals")).toBeInTheDocument();
});

test("a stage chip shows only deals at that stage, and All open goes back", async () => {
  const { user } = showDeals();
  await screen.findByRole("table");
  await user.click(screen.getByRole("button", { name: "Lost" }));
  expect(names()).toEqual(["Umbrella lost"]);
  expect(screen.getByRole("button", { name: "Lost" })).toHaveAttribute("aria-pressed", "true");
  await user.click(screen.getByRole("button", { name: "All open" }));
  expect(names()).toEqual(["Globex pilot", "Acme renewal"]);
});

test("a stage in the link picks that chip", async () => {
  showDeals(DEALS, { route: "/deals?stage=won" });
  await screen.findByRole("table");
  expect(names()).toEqual(["Initech won"]);
});

test("an unknown stage in the link falls back to All open", async () => {
  showDeals(DEALS, { route: "/deals?stage=bogus" });
  await screen.findByRole("table");
  expect(names()).toEqual(["Globex pilot", "Acme renewal"]);
  expect(screen.getByRole("button", { name: "All open" })).toHaveAttribute("aria-pressed", "true");
});

test("search matches the stage name as well as the deal, organization and contact", async () => {
  const { user } = showDeals(DEALS, { route: "/deals?stage=all" });
  await screen.findByRole("table");
  await user.type(screen.getByRole("searchbox", { name: "Search deals" }), "won");
  expect(names()).toEqual(["Initech won"]);
  await user.clear(screen.getByRole("searchbox", { name: "Search deals" }));
  await user.type(screen.getByRole("searchbox", { name: "Search deals" }), "ann archer");
  expect(names()).toHaveLength(3);
});

test("the columns sort by organization, contact, stage and money", async () => {
  const { user } = showDeals(DEALS, { route: "/deals?stage=all" });
  await screen.findByRole("table");
  const sortBy = (name: string) => user.click(screen.getByRole("button", { name }));
  await sortBy("Organization");
  expect(names()).toEqual(["Acme renewal", "Umbrella lost", "Globex pilot", "Initech won"]);
  await sortBy("Main contact");
  expect(names().at(-1)).toBe("Globex pilot");
  await sortBy("Stage");
  expect(names()).toEqual(["Globex pilot", "Acme renewal", "Initech won", "Umbrella lost"]);
  await sortBy("Name");
  expect(names()).toEqual(["Acme renewal", "Globex pilot", "Initech won", "Umbrella lost"]);
  for (const column of ["Value", "Probability", "Expected revenue"]) {
    await sortBy(column);
    expect(screen.getByRole("columnheader", { name: column })).not.toHaveAttribute("aria-sort", "none");
  }
});

test("shows a placeholder while the deals load", async () => {
  let release!: () => void;
  const arrives = new Promise<void>((resolve) => (release = resolve));
  showDeals(() => arrives.then(() => DEALS));
  expect(screen.queryByRole("table")).toBeNull();
  release();
  expect(await screen.findByRole("table")).toBeInTheDocument();
});

test("a failed load offers Retry, which shows the deals", async () => {
  let fail = true;
  const { user } = showDeals(() => (fail ? respond(500) : DEALS));
  expect(await screen.findByRole("alert")).toHaveTextContent("This page couldn't load.");
  fail = false;
  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("table")).toBeInTheDocument();
});

test("with no deals at all it says so and offers to add one", async () => {
  const { user } = showDeals([]);
  expect(await screen.findByText("No deals yet.")).toBeInTheDocument();
  await user.click(screen.getAllByRole("button", { name: "New deal" })[1]);
  expect(await screen.findByRole("dialog", { name: "New deal" })).toBeInTheDocument();
});

test("New deal opens an empty deal form, which closes on Cancel", async () => {
  const { user } = showDeals();
  await screen.findByRole("table");
  await user.click(screen.getByRole("button", { name: "New deal" }));
  const form = await screen.findByRole("dialog", { name: "New deal" });
  expect(within(form).getByLabelText(/^Name/)).toHaveValue("");
  await user.click(within(form).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("a row's Edit opens the form filled with that deal", async () => {
  const { user } = showDeals();
  await screen.findByRole("table");
  const row = screen.getByRole("row", { name: /Acme renewal/ });
  await user.click(within(row).getByRole("button", { name: "Edit deal" }));
  const form = await screen.findByRole("dialog", { name: "Edit deal" });
  expect(within(form).getByLabelText(/^Name/)).toHaveValue("Acme renewal");
});

test("a row's Delete asks first, then deletes the deal", async () => {
  const { calls, user } = showDeals(DEALS, {
    extra: { "GET /api/deals/1/delete-preview": { activities: 0 }, "DELETE /api/deals/1": respond(204) },
  });
  await screen.findByRole("table");
  const row = screen.getByRole("row", { name: /Acme renewal/ });
  await user.click(within(row).getByRole("button", { name: "Delete deal" }));
  const confirm = await screen.findByRole("dialog", { name: "Delete Acme renewal?" });
  expect(await within(confirm).findByText("This can't be undone.")).toBeInTheDocument();
  await user.click(within(confirm).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Deal deleted")).toBeInTheDocument();
  expect(calls.some((c) => c.method === "DELETE" && c.path === "/api/deals/1")).toBe(true);
});

test("clicking a row opens that deal", async () => {
  const { user } = showDeals();
  await screen.findByRole("table");
  await user.click(within(screen.getByRole("row", { name: /Acme renewal/ })).getByText("$20,000"));
  expect(await screen.findByText("Somewhere else")).toBeInTheDocument();
});
