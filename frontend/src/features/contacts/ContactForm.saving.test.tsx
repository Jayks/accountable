import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";

import { mockApi, renderScreen, respond, type Routes } from "../../test-utils";
import type { Contact } from "./api";
import { ContactForm } from "./ContactForm";

const ORGS = [
  { id: 1, name: "Acme", contact_count: 1 },
  { id: 2, name: "Globex", contact_count: 0 },
];

const ANN: Contact = {
  id: 10,
  name: "Ann Archer",
  email: "ann@acme.com",
  phone: "+1 555 0100",
  job_title: "CFO",
  organization_id: 1,
  organization_name: "Acme",
  status: "qualified",
};

function open(routes: Routes, props: Partial<ComponentProps<typeof ContactForm>> = {}) {
  const calls = mockApi({ "GET /api/organizations": ORGS, ...routes });
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  renderScreen(<ContactForm open onOpenChange={onOpenChange} onSaved={onSaved} {...props} />);
  const dialog = screen.getByRole("dialog");
  return { calls, onOpenChange, onSaved, dialog };
}

const field = (dialog: HTMLElement, label: RegExp) => within(dialog).getByLabelText(label);

async function fillNew(dialog: HTMLElement) {
  await userEvent.type(field(dialog, /^Name/), "Dee Dunn");
  await userEvent.type(field(dialog, /^Email/), "dee@acme.com");
  await within(dialog).findByRole("option", { name: "Acme" });
  await userEvent.selectOptions(field(dialog, /^Organization/), "1");
}

test("a new contact starts blank, as a lead, in the organization it was opened from", async () => {
  const { dialog } = open({}, { organizationId: 2 });
  expect(screen.getByRole("dialog", { name: "New contact" })).toBeInTheDocument();
  expect(field(dialog, /^Name/)).toHaveValue("");
  expect(field(dialog, /^Status/)).toHaveValue("lead");
  await within(dialog).findByRole("option", { name: "Globex" });
  expect(field(dialog, /^Organization/)).toHaveValue("2");
});

test("an existing contact fills the form", async () => {
  const { dialog } = open({}, { contact: ANN });
  expect(screen.getByRole("dialog", { name: "Edit contact" })).toBeInTheDocument();
  expect(field(dialog, /^Name/)).toHaveValue("Ann Archer");
  expect(field(dialog, /^Email/)).toHaveValue("ann@acme.com");
  expect(field(dialog, /^Job title/)).toHaveValue("CFO");
  expect(field(dialog, /^Phone/)).toHaveValue("+1 555 0100");
  expect(field(dialog, /^Status/)).toHaveValue("qualified");
});

test("a contact left without an organization or email by a delete is marked until filled", () => {
  const { dialog } = open({}, { contact: { ...ANN, email: null, organization_id: null, organization_name: null } });
  expect(within(dialog).getByText("No organization. Choose one to save.")).toBeInTheDocument();
  expect(within(dialog).getByText("No email. Enter one to save.")).toBeInTheDocument();
});

test("required fields are checked before anything is sent", async () => {
  const { calls, dialog } = open({});
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await within(dialog).findAllByText("This field is required")).not.toHaveLength(0);
  expect(field(dialog, /^Name/)).toHaveAttribute("aria-invalid", "true");
  expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
});

test("saving a new contact posts it, closes the form and reports the saved contact", async () => {
  const saved = { ...ANN, id: 11, name: "Dee Dunn", email: "dee@acme.com" };
  const { calls, dialog, onOpenChange, onSaved } = open({ "POST /api/contacts": saved });
  await fillNew(dialog);
  await userEvent.type(field(dialog, /^Phone/), "555 010 0200");
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Contact saved")).toBeInTheDocument();
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(onSaved).toHaveBeenCalledWith(saved);
  expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({
    name: "Dee Dunn",
    email: "dee@acme.com",
    organization_id: 1,
    phone: "555 010 0200",
    status: "lead",
  });
});

test("saving an existing contact puts it to that contact", async () => {
  const { calls, dialog, onSaved } = open({ "PUT /api/contacts/10": ANN }, { contact: ANN });
  await within(dialog).findByRole("option", { name: "Acme" });
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Contact saved")).toBeInTheDocument();
  expect(onSaved).toHaveBeenCalledWith(ANN);
  expect(calls.some((c) => c.method === "PUT" && c.path === "/api/contacts/10")).toBe(true);
});

test("a field the server rejects shows the server's message next to it and keeps the form open", async () => {
  const { dialog, onOpenChange } = open({
    "POST /api/contacts": respond(422, {
      detail: [{ loc: ["body", "email"], msg: "A contact with this email already exists", type: "value_error" }],
    }),
  });
  await fillNew(dialog);
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await within(dialog).findByText("A contact with this email already exists")).toBeInTheDocument();
  expect(field(dialog, /^Email/)).toHaveAttribute("aria-invalid", "true");
  expect(onOpenChange).not.toHaveBeenCalledWith(false);
});

test("a 422 that names no field becomes a toast", async () => {
  const { dialog } = open({
    "POST /api/contacts": respond(422, { detail: [{ loc: ["body"], msg: "Bad body", type: "value_error" }] }),
  });
  await fillNew(dialog);
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Couldn't save the contact. Try again.")).toBeInTheDocument();
});

test("a server failure becomes a toast and keeps the form open", async () => {
  const { dialog, onOpenChange } = open({ "POST /api/contacts": respond(500, { detail: "boom" }) });
  await fillNew(dialog);
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Couldn't save the contact. Try again.")).toBeInTheDocument();
  expect(onOpenChange).not.toHaveBeenCalledWith(false);
});

test("cancel closes the form without saving", async () => {
  const { calls, dialog, onOpenChange } = open({});
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
});
