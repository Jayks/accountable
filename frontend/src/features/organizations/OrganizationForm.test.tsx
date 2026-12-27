import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";

import { mockApi, renderScreen, respond, type Routes } from "../../test-utils";
import type { Organization } from "./api";
import { OrganizationForm } from "./OrganizationForm";

const ACME: Organization = {
  id: 1,
  name: "Acme",
  website: "https://acme.com",
  industry: "Retail",
  notes: "Big account",
  contact_count: 2,
  open_deal_count: 1,
  open_value: 48500,
};

function open(routes: Routes, props: Partial<ComponentProps<typeof OrganizationForm>> = {}) {
  const calls = mockApi(routes);
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  renderScreen(<OrganizationForm open onOpenChange={onOpenChange} onSaved={onSaved} {...props} />);
  return { calls, onOpenChange, onSaved, dialog: screen.getByRole("dialog") };
}

const field = (dialog: HTMLElement, label: RegExp) => within(dialog).getByLabelText(label);

test("a new organization starts blank", () => {
  const { dialog } = open({});
  expect(screen.getByRole("dialog", { name: "New organization" })).toBeInTheDocument();
  expect(field(dialog, /^Name/)).toHaveValue("");
  expect(field(dialog, /^Website/)).toHaveValue("");
});

test("an existing organization fills the form", () => {
  const { dialog } = open({}, { organization: ACME });
  expect(screen.getByRole("dialog", { name: "Edit organization" })).toBeInTheDocument();
  expect(field(dialog, /^Name/)).toHaveValue("Acme");
  expect(field(dialog, /^Website/)).toHaveValue("https://acme.com");
  expect(field(dialog, /^Industry/)).toHaveValue("Retail");
  expect(field(dialog, /^Notes/)).toHaveValue("Big account");
});

test("an organization with empty details fills them as blank", () => {
  const { dialog } = open({}, { organization: { ...ACME, website: null, industry: null, notes: null } });
  expect(field(dialog, /^Website/)).toHaveValue("");
  expect(field(dialog, /^Industry/)).toHaveValue("");
  expect(field(dialog, /^Notes/)).toHaveValue("");
});

test("the name is required and a bad website is caught before anything is sent", async () => {
  const { calls, dialog } = open({});
  await userEvent.type(field(dialog, /^Website/), "not a website");
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await within(dialog).findByText("This field is required")).toBeInTheDocument();
  expect(field(dialog, /^Name/)).toHaveAttribute("aria-invalid", "true");
  expect(field(dialog, /^Website/)).toHaveAttribute("aria-invalid", "true");
  expect(calls).toEqual([]);
});

test("saving a new organization posts it, closes the form and reports it", async () => {
  const saved = { ...ACME, id: 5, name: "Initech" };
  const { calls, dialog, onOpenChange, onSaved } = open({ "POST /api/organizations": saved });
  await userEvent.type(field(dialog, /^Name/), "Initech");
  await userEvent.type(field(dialog, /^Industry/), "Software");
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Organization saved")).toBeInTheDocument();
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(onSaved).toHaveBeenCalledWith(saved);
  expect(calls[0]).toMatchObject({ method: "POST", path: "/api/organizations" });
  expect(calls[0].body).toMatchObject({ name: "Initech", industry: "Software" });
});

test("saving an existing organization puts it to that organization", async () => {
  const { calls, dialog, onSaved } = open({ "PUT /api/organizations/1": ACME }, { organization: ACME });
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Organization saved")).toBeInTheDocument();
  expect(onSaved).toHaveBeenCalledWith(ACME);
  expect(calls[0]).toMatchObject({ method: "PUT", path: "/api/organizations/1" });
});

test("a field the server rejects shows the server's message next to it", async () => {
  const { dialog, onOpenChange } = open({
    "POST /api/organizations": respond(422, {
      detail: [{ loc: ["body", "name"], msg: "An organization with this name already exists", type: "value_error" }],
    }),
  });
  await userEvent.type(field(dialog, /^Name/), "Acme");
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await within(dialog).findByText("An organization with this name already exists")).toBeInTheDocument();
  expect(onOpenChange).not.toHaveBeenCalledWith(false);
});

test("a server failure becomes a toast and keeps the form open", async () => {
  const { dialog, onOpenChange } = open({ "POST /api/organizations": respond(500, { detail: "boom" }) });
  await userEvent.type(field(dialog, /^Name/), "Acme");
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Couldn't save the organization. Try again.")).toBeInTheDocument();
  expect(onOpenChange).not.toHaveBeenCalledWith(false);
});

test("cancel closes the form without saving", async () => {
  const { calls, dialog, onOpenChange } = open({});
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(calls).toEqual([]);
});
