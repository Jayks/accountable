import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mockApi, renderScreen, respond, type Routes } from "../../test-utils";
import type { Deal } from "./api";
import { DealPage } from "./DealPage";

const DEAL: Deal = {
  id: 7,
  name: "Renewal",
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

/** The requests every deal page makes besides the deal itself: its timeline and the lists its forms use. */
const lists: Routes = {
  "GET /api/deals/7/timeline": [],
  "GET /api/deals": [DEAL],
  "GET /api/contacts": [],
  "GET /api/organizations": [],
};

function showDeal(deal: Deal | ReturnType<typeof respond>, extra: Routes = {}, route = "/deals/7") {
  const calls = mockApi({ ...lists, "GET /api/deals/7": deal, ...extra });
  renderScreen(<DealPage />, { route, path: "/deals/:id" });
  return { calls, user: userEvent.setup() };
}

const stageSelect = () => screen.getByRole("combobox", { name: "Stage" });
const fact = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;

test("shows the deal's name, stage, money and links", async () => {
  showDeal(DEAL);
  expect(await screen.findByRole("heading", { name: "Renewal" })).toBeInTheDocument();
  expect(fact("Value")).toHaveTextContent("$20,000");
  expect(fact("Probability")).toHaveTextContent("50%");
  expect(fact("Expected revenue")).toHaveTextContent("$10,000");
  expect(fact("Expected close")).toBeInTheDocument();
  expect(within(fact("Organization")).getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/organizations/1");
  expect(within(fact("Main contact")).getByRole("link", { name: "Ann Archer" })).toHaveAttribute(
    "href",
    "/contacts/10",
  );
  expect(stageSelect()).toHaveValue("proposal");
  expect(screen.queryByText("Late")).toBeNull();
  expect(screen.queryByText("Lost reason")).toBeNull();
});

test("a late deal shows the Late badge", async () => {
  showDeal({ ...DEAL, late: true });
  expect(await screen.findByText("Late")).toBeInTheDocument();
});

test("a deal with no organization or main contact says so", async () => {
  showDeal({ ...DEAL, organization_id: null, organization_name: null, contact_id: null, contact_name: null });
  await screen.findByRole("heading", { name: "Renewal" });
  expect(fact("Organization")).toHaveTextContent("No organization");
  expect(fact("Main contact")).toHaveTextContent("No main contact");
});

test("a lost deal shows when it closed and why it was lost", async () => {
  showDeal({ ...DEAL, stage: "lost", probability: 0, lost_reason: "Went with a rival" });
  await screen.findByRole("heading", { name: "Renewal" });
  expect(fact("Closed")).toBeInTheDocument();
  expect(screen.queryByText("Expected close")).toBeNull();
  expect(screen.getByText("Lost reason")).toBeInTheDocument();
  expect(screen.getByText("Went with a rival")).toBeInTheDocument();
});

test("a lost deal with no reason says none was given", async () => {
  showDeal({ ...DEAL, stage: "lost", probability: 0, lost_reason: null });
  expect(await screen.findByText("No reason given")).toBeInTheDocument();
});

test("shows a placeholder while the deal loads", async () => {
  let release!: () => void;
  const arrives = new Promise<void>((resolve) => (release = resolve));
  showDeal(DEAL, { "GET /api/deals/7": () => arrives.then(() => DEAL) });
  expect(screen.queryByRole("heading", { name: "Renewal" })).toBeNull();
  release();
  expect(await screen.findByRole("heading", { name: "Renewal" })).toBeInTheDocument();
});

test("an id that can't name a deal says it doesn't exist, without asking the server", async () => {
  const { calls } = showDeal(DEAL, {}, "/deals/abc");
  expect(screen.getByRole("alert")).toHaveTextContent("That deal doesn't exist.");
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  expect(calls.some((c) => c.path.startsWith("/api/deals/"))).toBe(false);
});

test("a deal the server doesn't have says it doesn't exist", async () => {
  showDeal(respond(404, { detail: "Deal not found" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("That deal doesn't exist.");
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
});

test("a server failure offers Retry, which loads the deal", async () => {
  let fail = true;
  const { user } = showDeal(DEAL, { "GET /api/deals/7": () => (fail ? respond(500) : DEAL) });
  expect(await screen.findByRole("alert")).toHaveTextContent("This page couldn't load.");
  fail = false;
  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("heading", { name: "Renewal" })).toBeInTheDocument();
});

test("choosing a stage moves the deal to the top of that column", async () => {
  let current = DEAL;
  const { calls, user } = showDeal(DEAL, {
    "GET /api/deals/7": () => current,
    "POST /api/deals/7/move": ({ body }: { body: unknown }) => {
      current = { ...DEAL, ...(body as Partial<Deal>) };
      return current;
    },
  });
  await screen.findByRole("heading", { name: "Renewal" });
  await user.selectOptions(stageSelect(), "negotiation");
  expect(await screen.findByText("Deal moved to Negotiation")).toBeInTheDocument();
  expect(calls.find((c) => c.method === "POST")?.body).toEqual({ stage: "negotiation", index: 0 });
  await waitFor(() => expect(stageSelect()).toHaveValue("negotiation"));
});

test("a move the server refuses says so and keeps the old stage", async () => {
  const { user } = showDeal(DEAL, { "POST /api/deals/7/move": respond(500) });
  await screen.findByRole("heading", { name: "Renewal" });
  await user.selectOptions(stageSelect(), "won");
  expect(await screen.findByText("Couldn't move the deal. Try again.")).toBeInTheDocument();
  expect(stageSelect()).toHaveValue("proposal");
});

test("choosing Lost asks why, and sends the reason given", async () => {
  const { calls, user } = showDeal(DEAL, {
    "POST /api/deals/7/move": { ...DEAL, stage: "lost", lost_reason: "Too expensive" },
  });
  await screen.findByRole("heading", { name: "Renewal" });
  await user.selectOptions(stageSelect(), "lost");
  const ask = await screen.findByRole("dialog", { name: "Mark as lost" });
  await user.type(within(ask).getByLabelText(/Why was it lost/), "  Too expensive  ");
  await user.click(within(ask).getByRole("button", { name: "Mark as lost" }));
  expect(await screen.findByText("Deal moved to Lost")).toBeInTheDocument();
  expect(calls.find((c) => c.method === "POST")?.body).toEqual({
    stage: "lost",
    index: 0,
    lost_reason: "Too expensive",
  });
  expect(screen.queryByRole("dialog", { name: "Mark as lost" })).toBeNull();
});

test("marking lost with no reason sends none", async () => {
  const { calls, user } = showDeal(DEAL, { "POST /api/deals/7/move": { ...DEAL, stage: "lost" } });
  await screen.findByRole("heading", { name: "Renewal" });
  await user.selectOptions(stageSelect(), "lost");
  const ask = await screen.findByRole("dialog", { name: "Mark as lost" });
  await user.click(within(ask).getByRole("button", { name: "Mark as lost" }));
  await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
  expect(calls.find((c) => c.method === "POST")?.body).toEqual({ stage: "lost", index: 0 });
});

test("cancelling the lost reason leaves the deal where it was", async () => {
  const { calls, user } = showDeal(DEAL);
  await screen.findByRole("heading", { name: "Renewal" });
  await user.selectOptions(stageSelect(), "lost");
  const ask = await screen.findByRole("dialog", { name: "Mark as lost" });
  await user.click(within(ask).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Mark as lost" })).toBeNull());
  expect(stageSelect()).toHaveValue("proposal");
  expect(calls.some((c) => c.method === "POST")).toBe(false);
});

test("Escape closes the lost reason dialog without moving the deal", async () => {
  const { calls, user } = showDeal(DEAL);
  await screen.findByRole("heading", { name: "Renewal" });
  await user.selectOptions(stageSelect(), "lost");
  await screen.findByRole("dialog", { name: "Mark as lost" });
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Mark as lost" })).toBeNull());
  expect(calls.some((c) => c.method === "POST")).toBe(false);
});

test("the lost reason dialog starts empty each time it opens", async () => {
  const { user } = showDeal(DEAL);
  await screen.findByRole("heading", { name: "Renewal" });
  await user.selectOptions(stageSelect(), "lost");
  let ask = await screen.findByRole("dialog", { name: "Mark as lost" });
  await user.type(within(ask).getByLabelText(/Why was it lost/), "Half typed");
  await user.click(within(ask).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Mark as lost" })).toBeNull());
  await user.selectOptions(stageSelect(), "lost");
  ask = await screen.findByRole("dialog", { name: "Mark as lost" });
  expect(within(ask).getByLabelText(/Why was it lost/)).toHaveValue("");
});

test("Edit opens the deal form filled with the deal", async () => {
  const { user } = showDeal(DEAL);
  await screen.findByRole("heading", { name: "Renewal" });
  await user.click(screen.getByRole("button", { name: "Edit" }));
  const form = await screen.findByRole("dialog", { name: "Edit deal" });
  expect(within(form).getByLabelText(/^Name/)).toHaveValue("Renewal");
});

test("Log activity opens the activity form for this deal", async () => {
  const { user } = showDeal(DEAL);
  await screen.findByRole("heading", { name: "Renewal" });
  await user.click(screen.getByRole("button", { name: "Log activity" }));
  const form = await screen.findByRole("dialog", { name: "Log activity" });
  await waitFor(() => expect(within(form).getByLabelText("Deal")).toHaveValue("7"));
});

test("deleting the deal confirms what it affects, then goes back to the deals list", async () => {
  const { calls, user } = showDeal(DEAL, {
    "GET /api/deals/7/delete-preview": { activities: 2 },
    "DELETE /api/deals/7": respond(204),
  });
  await screen.findByRole("heading", { name: "Renewal" });
  await user.click(screen.getByRole("button", { name: "Delete" }));
  const confirm = await screen.findByRole("dialog", { name: "Delete Renewal?" });
  expect(
    await within(confirm).findByText("2 activities will be deleted because they're linked to nothing else."),
  ).toBeInTheDocument();
  await user.click(within(confirm).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Somewhere else")).toBeInTheDocument();
  expect(await screen.findByText("Deal deleted")).toBeInTheDocument();
  expect(calls.some((c) => c.method === "DELETE" && c.path === "/api/deals/7")).toBe(true);
});
