import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mockApi, renderScreen, respond, type Routes } from "../../test-utils";
import type { ActivityEntry, StageChangeEntry, TimelineEntry } from "./api";
import { Timeline } from "./Timeline";

const CALL: ActivityEntry = {
  kind: "activity",
  id: 5,
  at: "2026-12-20T10:30",
  type: "call",
  description: "Talked pricing",
  follow_up_date: "2026-12-22",
  follow_up_done: false,
  overdue: true,
  contact: { id: 10, name: "Ann Archer" },
  deal: { id: 7, name: "Renewal" },
  organization: { id: 1, name: "Acme" },
};

const EMAIL: ActivityEntry = {
  ...CALL,
  id: 6,
  type: "email",
  description: "Sent the contract",
  follow_up_date: "2027-01-10",
  follow_up_done: true,
  overdue: false,
  deal: null,
};

const NOTE: ActivityEntry = { ...CALL, id: 8, type: "note", description: "Met at the fair", follow_up_date: null };

const LOST: StageChangeEntry = {
  kind: "stage_change",
  id: 3,
  at: "2026-12-21T09:00",
  text: "Moved from Proposal to Lost",
  from_stage: "proposal",
  to_stage: "lost",
  lost_reason: "Went with a rival",
  contact: null,
  deal: { id: 7, name: "Renewal" },
  organization: { id: 1, name: "Acme" },
};

const MOVED: StageChangeEntry = { ...LOST, id: 2, text: "Moved from New to Proposal", lost_reason: null };

const TIMELINE: TimelineEntry[] = [LOST, CALL, EMAIL, NOTE, MOVED];

function showTimeline(
  resource: "organizations" | "contacts" | "deals",
  id: number,
  entries: unknown = TIMELINE,
  extra: Routes = {},
) {
  const calls = mockApi({
    [`GET /api/${resource}/${id}/timeline`]: entries,
    "GET /api/contacts": [{ id: 10, name: "Ann Archer", organization_id: 1 }],
    "GET /api/deals": [
      { id: 7, name: "Renewal", organization_id: 1, contact_id: 10, stage: "proposal" },
      { id: 9, name: "Old win", organization_id: 1, contact_id: null, stage: "won" },
    ],
    ...extra,
  });
  renderScreen(<Timeline resource={resource} id={id} />);
  return { calls, user: userEvent.setup() };
}

const entry = (text: string) => screen.getByText(text).closest("li") as HTMLElement;

test("shows activities and stage changes with their type, date and links", async () => {
  showTimeline("organizations", 1);
  expect(await screen.findByText("Talked pricing")).toBeInTheDocument();
  expect(screen.getAllByRole("listitem")).toHaveLength(5);
  const call = entry("Talked pricing");
  expect(within(call).getByText("Call")).toBeInTheDocument();
  expect(within(call).getByRole("link", { name: "Ann Archer" })).toHaveAttribute("href", "/contacts/10");
  expect(within(call).getByRole("link", { name: "Renewal" })).toHaveAttribute("href", "/deals/7");
  expect(within(entry("Sent the contract")).getByText("Email")).toBeInTheDocument();
  expect(within(entry("Sent the contract")).queryByRole("link", { name: "Renewal" })).toBeNull();
  expect(within(entry("Met at the fair")).getByText("Note")).toBeInTheDocument();
});

test("a stage change shows its lost reason when there is one", async () => {
  showTimeline("organizations", 1);
  await screen.findByText("Moved from Proposal to Lost");
  const lost = entry("Moved from Proposal to Lost");
  expect(within(lost).getByText("Reason: Went with a rival")).toBeInTheDocument();
  expect(within(lost).getByRole("link", { name: "Renewal" })).toBeInTheDocument();
  expect(within(lost).queryByRole("button")).toBeNull();
  expect(within(entry("Moved from New to Proposal")).queryByText(/Reason:/)).toBeNull();
});

test("on a deal's page, links to that same deal are left out", async () => {
  showTimeline("deals", 7);
  await screen.findByText("Talked pricing");
  expect(within(entry("Talked pricing")).queryByRole("link", { name: "Renewal" })).toBeNull();
  expect(within(entry("Talked pricing")).getByRole("link", { name: "Ann Archer" })).toBeInTheDocument();
  expect(within(entry("Moved from Proposal to Lost")).queryByRole("link")).toBeNull();
});

test("on a contact's page, links to that same contact are left out", async () => {
  showTimeline("contacts", 10, [CALL]);
  await screen.findByText("Talked pricing");
  expect(within(entry("Talked pricing")).queryByRole("link", { name: "Ann Archer" })).toBeNull();
  expect(within(entry("Talked pricing")).getByRole("link", { name: "Renewal" })).toBeInTheDocument();
});

test("follow-ups show their date, and an overdue one is marked", async () => {
  showTimeline("organizations", 1);
  await screen.findByText("Talked pricing");
  const call = entry("Talked pricing");
  expect(within(call).getByText(/^Follow up /)).toBeInTheDocument();
  expect(within(call).getByText("Overdue")).toBeInTheDocument();
  expect(within(call).getByRole("checkbox", { name: "Mark follow-up done: Talked pricing" })).not.toBeChecked();
  const email = entry("Sent the contract");
  expect(within(email).queryByText("Overdue")).toBeNull();
  expect(within(email).getByRole("checkbox", { name: "Mark follow-up not done: Sent the contract" })).toBeChecked();
  expect(within(entry("Met at the fair")).queryByRole("checkbox")).toBeNull();
});

test("ticking a follow-up marks it done and reloads the timeline", async () => {
  let done = false;
  const { calls, user } = showTimeline("organizations", 1, () => [{ ...CALL, follow_up_done: done, overdue: !done }], {
    "PATCH /api/activities/5/follow-up": ({ body }: { body: unknown }) => {
      done = (body as { done: boolean }).done;
      return { ...CALL, follow_up_done: done };
    },
  });
  await user.click(await screen.findByRole("checkbox", { name: "Mark follow-up done: Talked pricing" }));
  expect(await screen.findByRole("checkbox", { name: "Mark follow-up not done: Talked pricing" })).toBeChecked();
  expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ done: true });
  expect(screen.queryByText("Overdue")).toBeNull();
});

test("unticking a follow-up marks it not done", async () => {
  const { calls, user } = showTimeline("organizations", 1, [EMAIL], {
    "PATCH /api/activities/6/follow-up": EMAIL,
  });
  await user.click(await screen.findByRole("checkbox", { name: "Mark follow-up not done: Sent the contract" }));
  await waitFor(() => expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ done: false }));
});

test("a follow-up the server can't update says so", async () => {
  const { user } = showTimeline("organizations", 1, [CALL], { "PATCH /api/activities/5/follow-up": respond(500) });
  await user.click(await screen.findByRole("checkbox", { name: "Mark follow-up done: Talked pricing" }));
  expect(await screen.findByText("Couldn't update the follow-up. Try again.")).toBeInTheDocument();
});

test("shows a placeholder while the timeline loads", async () => {
  let release!: () => void;
  const arrives = new Promise<void>((resolve) => (release = resolve));
  showTimeline("deals", 7, () => arrives.then(() => TIMELINE));
  expect(screen.queryByRole("list")).toBeNull();
  release();
  expect(await screen.findByRole("list")).toBeInTheDocument();
});

test("an empty timeline says nothing has happened yet", async () => {
  showTimeline("deals", 7, []);
  expect(await screen.findByText("Nothing has happened here yet.")).toBeInTheDocument();
});

test("a timeline that fails to load offers Retry, which loads it", async () => {
  let fail = true;
  const { user } = showTimeline("deals", 7, () => (fail ? respond(500) : TIMELINE));
  expect(await screen.findByRole("alert")).toHaveTextContent("The timeline couldn't load.");
  fail = false;
  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Talked pricing")).toBeInTheDocument();
});

test("Edit opens the activity form filled with the activity, and saving sends it back", async () => {
  const { calls, user } = showTimeline("organizations", 1, TIMELINE, {
    "PUT /api/activities/5": { id: 5 },
  });
  await screen.findByText("Talked pricing");
  await user.click(within(entry("Talked pricing")).getByRole("button", { name: "Edit activity" }));
  const form = await screen.findByRole("dialog", { name: "Edit activity" });
  expect(within(form).getByLabelText(/Description/)).toHaveValue("Talked pricing");
  expect(within(form).getByLabelText(/Date and time/)).toHaveValue("2026-12-20T10:30");
  expect(within(form).getByRole("radio", { name: "Call" })).toHaveAttribute("aria-checked", "true");
  expect(within(form).getByLabelText("Follow up on")).toHaveValue("2026-12-22");
  await waitFor(() => expect(within(form).getByLabelText("Deal")).toHaveValue("7"));
  expect(within(form).getByLabelText("Contact")).toHaveValue("10");
  await user.type(within(form).getByLabelText(/Description/), " again");
  await user.click(within(form).getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Activity saved")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(calls.find((c) => c.method === "PUT")?.body).toMatchObject({
    type: "call",
    description: "Talked pricing again",
    contact_id: 10,
    deal_id: 7,
    follow_up_date: "2026-12-22",
  });
});

test("editing an activity with no follow-up, contact or deal starts those blank", async () => {
  const { user } = showTimeline("organizations", 1, [{ ...NOTE, contact: null, deal: null }]);
  await screen.findByText("Met at the fair");
  await user.click(screen.getByRole("button", { name: "Edit activity" }));
  const form = await screen.findByRole("dialog", { name: "Edit activity" });
  expect(within(form).getByLabelText("Follow up on")).toHaveValue("");
  expect(within(form).getByLabelText("Contact")).toHaveValue("");
  expect(within(form).getByLabelText("Deal")).toHaveValue("");
});

test("Delete asks first, and Cancel keeps the activity", async () => {
  const { calls, user } = showTimeline("organizations", 1);
  await screen.findByText("Talked pricing");
  await user.click(within(entry("Talked pricing")).getByRole("button", { name: "Delete activity" }));
  const confirm = await screen.findByRole("dialog", { name: "Delete this activity?" });
  await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(calls.some((c) => c.method === "DELETE")).toBe(false);
});

test("Escape closes the delete question without deleting", async () => {
  const { calls, user } = showTimeline("organizations", 1);
  await screen.findByText("Talked pricing");
  await user.click(within(entry("Talked pricing")).getByRole("button", { name: "Delete activity" }));
  await screen.findByRole("dialog", { name: "Delete this activity?" });
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(calls.some((c) => c.method === "DELETE")).toBe(false);
});

test("confirming Delete deletes the activity and closes the question", async () => {
  let entries: TimelineEntry[] = [CALL, NOTE];
  const { calls, user } = showTimeline("organizations", 1, () => entries, {
    "DELETE /api/activities/5": () => {
      entries = [NOTE];
      return respond(204);
    },
  });
  await screen.findByText("Talked pricing");
  await user.click(within(entry("Talked pricing")).getByRole("button", { name: "Delete activity" }));
  const confirm = await screen.findByRole("dialog", { name: "Delete this activity?" });
  await user.click(within(confirm).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Activity deleted")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(screen.queryByText("Talked pricing")).toBeNull());
  expect(calls.some((c) => c.method === "DELETE" && c.path === "/api/activities/5")).toBe(true);
});

test("a delete the server refuses says so and keeps the question open", async () => {
  const { user } = showTimeline("organizations", 1, TIMELINE, { "DELETE /api/activities/5": respond(500) });
  await screen.findByText("Talked pricing");
  await user.click(within(entry("Talked pricing")).getByRole("button", { name: "Delete activity" }));
  const confirm = await screen.findByRole("dialog", { name: "Delete this activity?" });
  await user.click(within(confirm).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Couldn't delete the activity. Try again.")).toBeInTheDocument();
  expect(screen.getByRole("dialog", { name: "Delete this activity?" })).toBeInTheDocument();
});
