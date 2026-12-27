import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mockApi, renderScreen, respond, type Routes } from "../../test-utils";
import type { Deal } from "../deals/api";
import type { ContactDetail } from "./api";
import { ContactPage } from "./ContactPage";

const DEAL: Deal = {
  id: 30,
  name: "Acme renewal",
  organization_id: 1,
  organization_name: "Acme",
  contact_id: 10,
  contact_name: "Ann Archer",
  stage: "proposal",
  value: 48500,
  probability: 50,
  expected_revenue: 24250,
  close_date: "2026-01-15",
  lost_reason: null,
  position: 0,
  late: true,
};

const ANN: ContactDetail = {
  id: 10,
  name: "Ann Archer",
  email: "ann@acme.com",
  phone: "+1 555 0100",
  job_title: "CFO",
  organization_id: 1,
  organization_name: "Acme",
  status: "customer",
  deals: [DEAL, { ...DEAL, id: 31, name: "Side project", organization_id: null, organization_name: null, late: false }],
};

const BARE: ContactDetail = {
  ...ANN,
  email: null,
  phone: null,
  job_title: null,
  organization_id: null,
  organization_name: null,
  status: "lead",
  deals: [],
};

function show(routes: Routes, route = "/contacts/10") {
  const calls = mockApi({ "GET /api/contacts/10/timeline": [], ...routes });
  renderScreen(<ContactPage />, { route, path: "/contacts/:id" });
  return calls;
}

test("an id that can't name a contact says it doesn't exist without asking the backend", () => {
  const calls = show({}, "/contacts/abc");
  expect(screen.getByRole("alert")).toHaveTextContent("That contact doesn't exist.");
  expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  expect(calls).toEqual([]);
});

test("a contact the backend doesn't have says it doesn't exist, with no retry", async () => {
  show({ "GET /api/contacts/10": respond(404, { detail: "Contact not found" }) });
  expect(await screen.findByText("That contact doesn't exist.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
});

test("a failed load offers a retry that shows the contact once it works", async () => {
  let fail = true;
  show({ "GET /api/contacts/10": () => (fail ? respond(500, { detail: "boom" }) : ANN) });
  expect(await screen.findByText("This page couldn't load.")).toBeInTheDocument();
  fail = false;
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("heading", { name: "Ann Archer" })).toBeInTheDocument();
});

test("the page shows a placeholder while the contact loads", () => {
  show({ "GET /api/contacts/10": () => new Promise(() => {}) });
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("the contact's facts and deals show, with links to its organization and deals", async () => {
  show({ "GET /api/contacts/10": ANN });
  expect(await screen.findByRole("heading", { name: "Ann Archer" })).toBeInTheDocument();
  expect(screen.getByText("Customer")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/organizations/1");
  expect(screen.getByText("CFO")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "ann@acme.com" })).toHaveAttribute("href", "mailto:ann@acme.com");
  expect(screen.getByText("+1 555 0100")).toBeInTheDocument();
  expect(screen.getByText("Deals (2)")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Acme renewal" })).toHaveAttribute("href", "/deals/30");
  const side = screen.getByRole("link", { name: "Side project" }).closest("li");
  expect(side).not.toBeNull();
  expect(within(side as HTMLElement).getByText("No organization")).toBeInTheDocument();
  expect(screen.getAllByText("$48,500")).toHaveLength(2);
  expect(await screen.findByText("Nothing has happened here yet.")).toBeInTheDocument();
});

test("a contact with gaps says what is missing", async () => {
  show({ "GET /api/contacts/10": BARE });
  expect(await screen.findByRole("heading", { name: "Ann Archer" })).toBeInTheDocument();
  expect(screen.getByText("No organization")).toBeInTheDocument();
  expect(screen.getByText("No email")).toBeInTheDocument();
  expect(screen.getAllByText("Not set")).toHaveLength(2);
  expect(screen.getByText("Not the main contact on any deal.")).toBeInTheDocument();
});

test("editing the contact saves the change and shows it", async () => {
  let current = ANN;
  const calls = show({
    "GET /api/contacts/10": () => current,
    "GET /api/organizations": [{ id: 1, name: "Acme", contact_count: 1 }],
    "PUT /api/contacts/10": ({ body }: { body: unknown }) => {
      current = { ...current, name: (body as { name: string }).name };
      return current;
    },
  });
  await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
  const dialog = screen.getByRole("dialog", { name: "Edit contact" });
  const name = within(dialog).getByLabelText(/^Name/);
  expect(name).toHaveValue("Ann Archer");
  await userEvent.clear(name);
  await userEvent.type(name, "Ann Baker");
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("heading", { name: "Ann Baker" })).toBeInTheDocument();
  expect(screen.getByText("Contact saved")).toBeInTheDocument();
  expect(calls.find((c) => c.method === "PUT")?.body).toMatchObject({ name: "Ann Baker", organization_id: 1 });
});

test("log activity opens the activity form for this contact", async () => {
  show({ "GET /api/contacts/10": ANN });
  await userEvent.click(await screen.findByRole("button", { name: "Log activity" }));
  expect(screen.getByRole("dialog", { name: "Log activity" })).toBeInTheDocument();
});

test("deleting the contact warns about its deals, then leaves for the contact list", async () => {
  const calls = show({
    "GET /api/contacts/10": ANN,
    "GET /api/contacts/10/delete-preview": { deals: 2, activities: 0 },
    "DELETE /api/contacts/10": respond(204),
  });
  await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
  const dialog = screen.getByRole("dialog", { name: "Delete Ann Archer?" });
  expect(await within(dialog).findByText("2 deals will be left with no main contact.")).toBeInTheDocument();
  await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Somewhere else")).toBeInTheDocument();
  expect(screen.getByText("Contact deleted")).toBeInTheDocument();
  expect(calls.some((c) => c.method === "DELETE" && c.path === "/api/contacts/10")).toBe(true);
});
