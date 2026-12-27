import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mockApi, renderScreen, respond, type Routes } from "../../test-utils";
import type { Organization } from "./api";
import { OrganizationsPage } from "./OrganizationsPage";

const ORGS: Organization[] = [
  {
    id: 1,
    name: "Globex",
    website: "https://globex.com",
    industry: "Energy",
    notes: null,
    contact_count: 3,
    open_deal_count: 2,
    open_value: 90000,
  },
  {
    id: 2,
    name: "acme",
    website: null,
    industry: null,
    notes: null,
    contact_count: 0,
    open_deal_count: 0,
    open_value: 0,
  },
  {
    id: 3,
    name: "Initech",
    website: "initech.io",
    industry: "Software",
    notes: "Old friends",
    contact_count: 1,
    open_deal_count: 1,
    open_value: 12000,
  },
];

function show(routes: Routes = { "GET /api/organizations": ORGS }, route = "/organizations") {
  const calls = mockApi(routes);
  renderScreen(<OrganizationsPage />, { route, path: "/organizations" });
  return calls;
}

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[0].textContent);

const rowOf = (name: string) => screen.getByRole("link", { name }).closest("tr") as HTMLElement;

test("organizations list by name, with their figures and dashes for missing details", async () => {
  show();
  expect(screen.getByRole("heading", { name: "Organizations" })).toBeInTheDocument();
  expect(await screen.findByRole("link", { name: "Globex" })).toHaveAttribute("href", "/organizations/1");
  expect(names()).toEqual(["acme", "Globex", "Initech"]);
  expect(within(rowOf("Globex")).getByText("globex.com")).toBeInTheDocument();
  expect(within(rowOf("Globex")).getByText("$90,000")).toBeInTheDocument();
  expect(within(rowOf("Initech")).getByText("initech.io")).toBeInTheDocument();
  expect(within(rowOf("acme")).getAllByText("–")).toHaveLength(2);
  expect(screen.getByText("3 organizations")).toBeInTheDocument();
});

test("each column sorts, with missing values last", async () => {
  show();
  await screen.findByRole("table");
  const header = (name: string) => screen.getByRole("button", { name });
  await userEvent.click(header("Industry"));
  expect(names()).toEqual(["Globex", "Initech", "acme"]);
  await userEvent.click(header("Website"));
  expect(names()).toEqual(["Globex", "Initech", "acme"]);
  await userEvent.click(header("Contacts"));
  expect(names()).toEqual(["acme", "Initech", "Globex"]);
  await userEvent.click(header("Open deals"));
  expect(names()).toEqual(["acme", "Initech", "Globex"]);
  await userEvent.click(header("Open value"));
  expect(names()).toEqual(["acme", "Initech", "Globex"]);
  await userEvent.click(header("Open value"));
  expect(names()).toEqual(["Globex", "Initech", "acme"]);
});

test("search looks through name, industry and website", async () => {
  show();
  await screen.findByRole("table");
  const search = screen.getByRole("searchbox", { name: "Search organizations" });
  await userEvent.type(search, "energy");
  expect(names()).toEqual(["Globex"]);
  await userEvent.clear(search);
  await userEvent.type(search, "initech.io");
  expect(names()).toEqual(["Initech"]);
});

test("a failed load offers a retry", async () => {
  let fail = true;
  show({ "GET /api/organizations": () => (fail ? respond(500) : ORGS) });
  expect(await screen.findByRole("alert")).toHaveTextContent("This page couldn't load.");
  fail = false;
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("link", { name: "Globex" })).toBeInTheDocument();
});

test("with no organizations the page says so and offers to add one", async () => {
  show({ "GET /api/organizations": [] });
  expect(await screen.findByText("No organizations yet.")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "New organization" })).toHaveLength(2);
});

test("a new organization is saved from the form and joins the list", async () => {
  let list = ORGS;
  const calls = show({
    "GET /api/organizations": () => list,
    "POST /api/organizations": () => {
      const created = { ...ORGS[1], id: 4, name: "Umbrella" };
      list = [...list, created];
      return created;
    },
  });
  await screen.findByRole("table");
  await userEvent.click(screen.getByRole("button", { name: "New organization" }));
  const dialog = screen.getByRole("dialog", { name: "New organization" });
  await userEvent.type(within(dialog).getByLabelText(/^Name/), "Umbrella");
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("link", { name: "Umbrella" })).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({ name: "Umbrella" });
});

test("the edit button opens the form filled with that organization, and cancel closes it", async () => {
  show();
  await screen.findByRole("table");
  await userEvent.click(within(rowOf("Initech")).getByRole("button", { name: "Edit organization" }));
  const dialog = screen.getByRole("dialog", { name: "Edit organization" });
  expect(within(dialog).getByLabelText(/^Name/)).toHaveValue("Initech");
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("the delete button warns what is left behind, deletes and refreshes the list", async () => {
  let list = ORGS;
  show({
    "GET /api/organizations": () => list,
    "GET /api/organizations/1/delete-preview": { contacts: 3, deals: 2, activities: 0 },
    "DELETE /api/organizations/1": () => {
      list = list.filter((o) => o.id !== 1);
      return respond(204);
    },
  });
  await screen.findByRole("table");
  await userEvent.click(within(rowOf("Globex")).getByRole("button", { name: "Delete organization" }));
  const dialog = screen.getByRole("dialog", { name: "Delete Globex?" });
  expect(
    await within(dialog).findByText("3 contacts and 2 deals will be left with no organization."),
  ).toBeInTheDocument();
  await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Organization deleted")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Globex" })).not.toBeInTheDocument();
  expect(screen.getByText("2 organizations")).toBeInTheDocument();
});

test("clicking a row opens that organization", async () => {
  show();
  await userEvent.click(await screen.findByText("Software"));
  expect(await screen.findByText("Somewhere else")).toBeInTheDocument();
});
