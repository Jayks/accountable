import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";

import { mockApi, renderScreen, respond, type Routes } from "../../test-utils";
import { ActivityForm } from "./ActivityForm";
import type { ActivityEntry } from "./api";

const CONTACTS = [{ id: 10, name: "Ann Archer", organization_id: 1 }];
const DEALS = [
  { id: 1, name: "Acme renewal", organization_id: 1, contact_id: 10, stage: "proposal" },
  { id: 3, name: "Acme old", organization_id: 1, contact_id: null, stage: "won" },
];

const OLD_DEAL_NOTE: ActivityEntry = {
  kind: "activity",
  id: 4,
  at: "2026-11-02T09:15:00",
  type: "email",
  description: "Thanked them",
  follow_up_date: null,
  follow_up_done: false,
  overdue: false,
  contact: null,
  deal: { id: 3, name: "Acme old" },
  organization: { id: 1, name: "Acme" },
};

function setup(props: Partial<ComponentProps<typeof ActivityForm>> = {}, routes: Routes = {}) {
  const calls = mockApi({ "GET /api/contacts": CONTACTS, "GET /api/deals": DEALS, ...routes });
  const onOpenChange = vi.fn();
  renderScreen(<ActivityForm open onOpenChange={onOpenChange} {...props} />);
  return { calls, onOpenChange, user: userEvent.setup() };
}

const dealOptions = () =>
  within(screen.getByLabelText("Deal"))
    .getAllByRole("option")
    .map((o) => o.textContent);

test("a 422 from the server is shown next to its field, and the form stays open", async () => {
  const { onOpenChange, user } = setup(
    { from: { contactId: 10 } },
    {
      "POST /api/activities": respond(422, {
        detail: [{ loc: ["body", "description"], msg: "Keep it under 5,000 characters", type: "value_error" }],
      }),
    },
  );
  await user.type(screen.getByLabelText(/Description/), "Too long, says the server");
  await user.click(screen.getByRole("button", { name: "Save" }));
  const message = await screen.findByText("Keep it under 5,000 characters");
  expect(message.closest("div")).toContainElement(screen.getByLabelText(/Description/));
  expect(screen.getByLabelText(/Description/)).toHaveAttribute("aria-invalid", "true");
  expect(onOpenChange).not.toHaveBeenCalled();
});

test("any other failure to save says so in a toast, and the form stays open", async () => {
  const { onOpenChange, user } = setup({ from: { contactId: 10 } }, { "POST /api/activities": respond(500) });
  await user.type(screen.getByLabelText(/Description/), "Server is down");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Couldn't save the activity. Try again.")).toBeInTheDocument();
  expect(onOpenChange).not.toHaveBeenCalled();
});

test("a saved activity closes the form", async () => {
  const { onOpenChange, user } = setup({ from: { contactId: 10 } }, { "POST /api/activities": { id: 1 } });
  await user.type(screen.getByLabelText(/Description/), "All good");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(await screen.findByText("Activity saved")).toBeInTheDocument();
});

test("Cancel closes the form without saving", async () => {
  const { calls, onOpenChange, user } = setup({ from: { contactId: 10 } });
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(calls.some((c) => c.method === "POST")).toBe(false);
});

test("with no contact chosen, only open deals are offered", async () => {
  setup();
  await waitFor(() => expect(dealOptions()).toEqual(["No deal", "Acme renewal"]));
});

test("editing an activity on a closed deal still offers that deal, and saves it with a PUT", async () => {
  const { calls, user } = setup({ activity: OLD_DEAL_NOTE }, { "PUT /api/activities/4": { id: 4 } });
  expect(screen.getByRole("dialog", { name: "Edit activity" })).toBeInTheDocument();
  await waitFor(() => expect(dealOptions()).toEqual(["No deal", "Acme old", "Acme renewal"]));
  expect(screen.getByLabelText("Deal")).toHaveValue("3");
  expect(screen.getByRole("radio", { name: "Email" })).toHaveAttribute("aria-checked", "true");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
  expect(calls.find((c) => c.method === "PUT")).toMatchObject({
    path: "/api/activities/4",
    body: { type: "email", description: "Thanked them", contact_id: null, deal_id: 3, follow_up_date: null },
  });
});
