import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mockApi, renderScreen, respond, type Routes } from "../../test-utils";
import type { Contact } from "./api";
import { ContactsPage } from "./ContactsPage";

const CONTACTS: Contact[] = [
  {
    id: 1,
    name: "Bea Bell",
    email: "bea@globex.com",
    phone: "+1 555 0101",
    job_title: "CTO",
    organization_id: 2,
    organization_name: "Globex",
    status: "qualified",
  },
  {
    id: 2,
    name: "ann Archer",
    email: null,
    phone: null,
    job_title: null,
    organization_id: null,
    organization_name: null,
    status: "lead",
  },
  {
    id: 3,
    name: "Cal Cole",
    email: "cal@acme.com",
    phone: null,
    job_title: "Buyer",
    organization_id: 1,
    organization_name: "Acme",
    status: "customer",
  },
];

function show(routes: Routes = { "GET /api/contacts": CONTACTS }, route = "/contacts") {
  const calls = mockApi(routes);
  renderScreen(<ContactsPage />, { route, path: "/contacts" });
  return calls;
}

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[0].textContent);

const chip = (name: RegExp) => screen.getByRole("button", { name });

test("contacts list by name, with links and dashes for missing details", async () => {
  show();
  expect(await screen.findByRole("link", { name: "Bea Bell" })).toHaveAttribute("href", "/contacts/1");
  expect(names()).toEqual(["ann Archer", "Bea Bell", "Cal Cole"]);
  expect(screen.getByRole("link", { name: "Globex" })).toHaveAttribute("href", "/organizations/2");
  const ann = screen.getByRole("link", { name: "ann Archer" }).closest("tr") as HTMLElement;
  expect(within(ann).getByText("No organization")).toBeInTheDocument();
  expect(within(ann).getAllByText("–")).toHaveLength(3);
  expect(within(ann).getByText("Lead")).toBeInTheDocument();
  expect(screen.getByText("+1 555 0101")).toBeInTheDocument();
  expect(screen.getByText("3 contacts")).toBeInTheDocument();
});

test("the page title says Contacts", async () => {
  show();
  expect(screen.getByRole("heading", { name: "Contacts" })).toBeInTheDocument();
  await screen.findByRole("table");
});

test("each column sorts, with missing values last", async () => {
  show();
  await screen.findByRole("table");
  const header = (name: string) => screen.getByRole("button", { name });
  await userEvent.click(header("Organization"));
  expect(names()).toEqual(["Cal Cole", "Bea Bell", "ann Archer"]);
  await userEvent.click(header("Job title"));
  expect(names()).toEqual(["Cal Cole", "Bea Bell", "ann Archer"]);
  await userEvent.click(header("Email"));
  expect(names()).toEqual(["Bea Bell", "Cal Cole", "ann Archer"]);
  await userEvent.click(header("Phone"));
  expect(header("Phone").closest("th")).toHaveAttribute("aria-sort", "ascending");
  expect(names()[0]).toBe("Bea Bell");
  await userEvent.click(header("Status"));
  expect(names()).toEqual(["ann Archer", "Bea Bell", "Cal Cole"]);
  await userEvent.click(header("Status"));
  expect(names()).toEqual(["Cal Cole", "Bea Bell", "ann Archer"]);
});

test("status chips count each status and filter the list", async () => {
  show();
  await screen.findByRole("table");
  expect(chip(/^All/)).toHaveTextContent("3");
  expect(chip(/^Lead/)).toHaveTextContent("1");
  await userEvent.click(chip(/^Customer/));
  expect(chip(/^Customer/)).toHaveAttribute("aria-pressed", "true");
  expect(names()).toEqual(["Cal Cole"]);
  expect(screen.getByText("1 of 3 contacts")).toBeInTheDocument();
  await userEvent.click(chip(/^All/));
  expect(names()).toHaveLength(3);
  expect(chip(/^All/)).toHaveAttribute("aria-pressed", "true");
});

test("a status in the link filters the list", async () => {
  show(undefined, "/contacts?status=qualified");
  await screen.findByRole("table");
  expect(names()).toEqual(["Bea Bell"]);
  expect(chip(/^Qualified/)).toHaveAttribute("aria-pressed", "true");
});

test("an unknown status in the link shows everyone, with All highlighted", async () => {
  show(undefined, "/contacts?status=bogus");
  await screen.findByRole("table");
  expect(names()).toHaveLength(3);
  expect(chip(/^All/)).toHaveAttribute("aria-pressed", "true");
});

test("search looks through the status label too", async () => {
  show();
  await screen.findByRole("table");
  await userEvent.type(screen.getByRole("searchbox", { name: "Search contacts" }), "customer");
  expect(names()).toEqual(["Cal Cole"]);
});

test("a failed load offers a retry", async () => {
  let fail = true;
  show({ "GET /api/contacts": () => (fail ? respond(500) : CONTACTS) });
  expect(await screen.findByRole("alert")).toHaveTextContent("This page couldn't load.");
  fail = false;
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("link", { name: "Bea Bell" })).toBeInTheDocument();
});

test("with no contacts the page says so and offers to add one", async () => {
  show({ "GET /api/contacts": [] });
  expect(await screen.findByText("No contacts yet.")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "New contact" })).toHaveLength(2);
});

test("a new contact is saved from the form and joins the list", async () => {
  let list = CONTACTS;
  const calls = show({
    "GET /api/contacts": () => list,
    "GET /api/organizations": [{ id: 1, name: "Acme", contact_count: 1 }],
    "POST /api/contacts": ({ body }: { body: unknown }) => {
      const created = { ...CONTACTS[2], id: 4, name: "Dee Dunn", email: "dee@acme.com" };
      list = [...list, created];
      return { ...created, sent: body };
    },
  });
  await screen.findByRole("table");
  await userEvent.click(screen.getByRole("button", { name: "New contact" }));
  const dialog = screen.getByRole("dialog", { name: "New contact" });
  await userEvent.type(within(dialog).getByLabelText(/^Name/), "Dee Dunn");
  await userEvent.type(within(dialog).getByLabelText(/^Email/), "dee@acme.com");
  await within(dialog).findByRole("option", { name: "Acme" });
  await userEvent.selectOptions(within(dialog).getByLabelText(/^Organization/), "1");
  await userEvent.selectOptions(within(dialog).getByLabelText(/^Status/), "customer");
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("link", { name: "Dee Dunn" })).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({
    name: "Dee Dunn",
    email: "dee@acme.com",
    organization_id: 1,
    status: "customer",
  });
});

test("the edit button opens the form filled with that contact", async () => {
  show({ "GET /api/contacts": CONTACTS, "GET /api/organizations": [] });
  await screen.findByRole("table");
  const row = screen.getByRole("link", { name: "Cal Cole" }).closest("tr") as HTMLElement;
  await userEvent.click(within(row).getByRole("button", { name: "Edit contact" }));
  const dialog = screen.getByRole("dialog", { name: "Edit contact" });
  expect(within(dialog).getByLabelText(/^Name/)).toHaveValue("Cal Cole");
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("the delete button confirms, deletes and refreshes the list", async () => {
  let list = CONTACTS;
  show({
    "GET /api/contacts": () => list,
    "GET /api/contacts/3/delete-preview": { deals: 0, activities: 2 },
    "DELETE /api/contacts/3": () => {
      list = list.filter((c) => c.id !== 3);
      return respond(204);
    },
  });
  await screen.findByRole("table");
  const row = screen.getByRole("link", { name: "Cal Cole" }).closest("tr") as HTMLElement;
  await userEvent.click(within(row).getByRole("button", { name: "Delete contact" }));
  const dialog = screen.getByRole("dialog", { name: "Delete Cal Cole?" });
  expect(
    await within(dialog).findByText("2 activities will be deleted because they're linked to nothing else."),
  ).toBeInTheDocument();
  await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Contact deleted")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Cal Cole" })).not.toBeInTheDocument();
  expect(screen.getByText("2 contacts")).toBeInTheDocument();
});

test("clicking a row opens that contact", async () => {
  show();
  await userEvent.click(await screen.findByText("Buyer"));
  expect(await screen.findByText("Somewhere else")).toBeInTheDocument();
});
