import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mockApi, renderScreen, respond, type Routes } from "../../test-utils";
import type { Contact } from "../contacts/api";
import type { Deal } from "../deals/api";
import type { OrganizationDetail } from "./api";
import { OrganizationPage } from "./OrganizationPage";

const CONTACT: Contact = {
  id: 10,
  name: "Ann Archer",
  email: "ann@acme.com",
  phone: null,
  job_title: "CFO",
  organization_id: 1,
  organization_name: "Acme",
  status: "customer",
};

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

const ACME: OrganizationDetail = {
  id: 1,
  name: "Acme",
  website: "https://acme.com",
  industry: "Retail",
  notes: "Big account",
  contact_count: 3,
  open_deal_count: 2,
  open_value: 60500,
  open_expected: 30250,
  contacts: [
    CONTACT,
    { ...CONTACT, id: 11, name: "Bea Bell", job_title: null, email: "bea@acme.com", status: "lead" },
    { ...CONTACT, id: 12, name: "Cal Cole", job_title: null, email: null, status: "qualified" },
  ],
  deals: [DEAL, { ...DEAL, id: 31, name: "Pilot", contact_id: null, contact_name: null, value: 12000, late: false }],
};

const BARE: OrganizationDetail = {
  ...ACME,
  website: null,
  industry: null,
  notes: null,
  contact_count: 0,
  open_deal_count: 0,
  open_value: 0,
  open_expected: 0,
  contacts: [],
  deals: [],
};

function show(routes: Routes, route = "/organizations/1") {
  const calls = mockApi({ "GET /api/organizations/1/timeline": [], ...routes });
  renderScreen(<OrganizationPage />, { route, path: "/organizations/:id" });
  return calls;
}

test("an id that can't name an organization says it doesn't exist without asking the backend", () => {
  const calls = show({}, "/organizations/abc");
  expect(screen.getByRole("alert")).toHaveTextContent("That organization doesn't exist.");
  expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  expect(calls).toEqual([]);
});

test("an organization the backend doesn't have says it doesn't exist, with no retry", async () => {
  show({ "GET /api/organizations/1": respond(404, { detail: "Organization not found" }) });
  expect(await screen.findByText("That organization doesn't exist.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
});

test("a failed load offers a retry that shows the organization once it works", async () => {
  let fail = true;
  show({ "GET /api/organizations/1": () => (fail ? respond(500, { detail: "boom" }) : ACME) });
  expect(await screen.findByText("This page couldn't load.")).toBeInTheDocument();
  fail = false;
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("heading", { name: "Acme" })).toBeInTheDocument();
});

test("the page shows a placeholder while the organization loads", () => {
  show({ "GET /api/organizations/1": () => new Promise(() => {}) });
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("the organization's figures, details, contacts and deals show", async () => {
  show({ "GET /api/organizations/1": ACME });
  expect(await screen.findByRole("heading", { name: "Acme" })).toBeInTheDocument();
  expect(screen.getAllByText("Retail")).toHaveLength(2);
  expect(screen.getByText("$60,500")).toBeInTheDocument();
  expect(screen.getByText("$30,250")).toBeInTheDocument();
  const website = screen.getByRole("link", { name: "acme.com" });
  expect(website).toHaveAttribute("href", "https://acme.com");
  expect(website).toHaveAttribute("target", "_blank");
  expect(screen.getByText("Big account")).toBeInTheDocument();
  expect(screen.getByText("Contacts (3)")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Ann Archer" })).toHaveAttribute("href", "/contacts/10");
  const line = (name: string) => screen.getByRole("link", { name }).closest("li") as HTMLElement;
  expect(within(line("Ann Archer")).getByText("CFO")).toBeInTheDocument();
  expect(within(line("Bea Bell")).getByText("bea@acme.com")).toBeInTheDocument();
  expect(within(line("Cal Cole")).getByText("Qualified")).toBeInTheDocument();
  expect(screen.getByText("Deals (2)")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Acme renewal" })).toHaveAttribute("href", "/deals/30");
  expect(within(line("Pilot")).getByText("No main contact")).toBeInTheDocument();
  expect(within(line("Pilot")).getByText("$12,000")).toBeInTheDocument();
  expect(await screen.findByText("Nothing has happened here yet.")).toBeInTheDocument();
});

test("an organization with nothing filled in says what is missing", async () => {
  show({ "GET /api/organizations/1": BARE });
  expect(await screen.findByRole("heading", { name: "Acme" })).toBeInTheDocument();
  expect(screen.getByText("No website")).toBeInTheDocument();
  expect(screen.getByText("Not set")).toBeInTheDocument();
  expect(screen.getByText("No notes")).toBeInTheDocument();
  expect(screen.getByText("No contacts yet.")).toBeInTheDocument();
  expect(screen.getByText("No deals yet.")).toBeInTheDocument();
  expect(screen.getByText("Contacts (0)")).toBeInTheDocument();
});

test("editing the organization saves the change and shows it", async () => {
  let current = ACME;
  const calls = show({
    "GET /api/organizations/1": () => current,
    "PUT /api/organizations/1": ({ body }: { body: unknown }) => {
      current = { ...current, name: (body as { name: string }).name };
      return current;
    },
  });
  await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
  const dialog = screen.getByRole("dialog", { name: "Edit organization" });
  const name = within(dialog).getByLabelText(/^Name/);
  expect(name).toHaveValue("Acme");
  await userEvent.clear(name);
  await userEvent.type(name, "Acme Corp");
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("heading", { name: "Acme Corp" })).toBeInTheDocument();
  expect(calls.find((c) => c.method === "PUT")?.body).toMatchObject({ name: "Acme Corp" });
});

test("new contact opens the contact form with this organization chosen", async () => {
  show({
    "GET /api/organizations/1": ACME,
    "GET /api/organizations": [{ id: 1, name: "Acme", contact_count: 3 }],
  });
  await userEvent.click(await screen.findByRole("button", { name: "New contact" }));
  const dialog = screen.getByRole("dialog", { name: "New contact" });
  await within(dialog).findByRole("option", { name: "Acme" });
  expect(within(dialog).getByLabelText(/^Organization/)).toHaveValue("1");
});

test("new deal opens the deal form", async () => {
  show({ "GET /api/organizations/1": ACME });
  await userEvent.click(await screen.findByRole("button", { name: "New deal" }));
  expect(screen.getByRole("dialog", { name: "New deal" })).toBeInTheDocument();
});

test("deleting the organization warns what is left behind, then leaves for the organization list", async () => {
  const calls = show({
    "GET /api/organizations/1": ACME,
    "GET /api/organizations/1/delete-preview": { contacts: 3, deals: 0, activities: 1 },
    "DELETE /api/organizations/1": respond(204),
  });
  await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
  const dialog = screen.getByRole("dialog", { name: "Delete Acme?" });
  expect(await within(dialog).findByText("3 contacts will be left with no organization.")).toBeInTheDocument();
  await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Somewhere else")).toBeInTheDocument();
  expect(screen.getByText("Organization deleted")).toBeInTheDocument();
  expect(calls.some((c) => c.method === "DELETE" && c.path === "/api/organizations/1")).toBe(true);
});
