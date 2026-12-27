import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";

import type { Deal } from "./api";
import { DealForm } from "./DealForm";

const ORGS = [
  { id: 1, name: "Acme", contact_count: 2 },
  { id: 2, name: "Globex", contact_count: 1 },
];
const CONTACTS = [
  { id: 10, name: "Ann Archer", organization_id: 1 },
  { id: 11, name: "Bob Baker", organization_id: 1 },
  { id: 12, name: "Cy Carter", organization_id: 2 },
];

const EXISTING: Deal = {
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

let sent: { method: string; url: string; body: Record<string, unknown> }[] = [];
let failWith: { status: number; body: unknown } | null = null;
let listsArrive: Promise<void> = Promise.resolve();

beforeEach(() => {
  sent = [];
  failWith = null;
  listsArrive = Promise.resolve();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 26, 12, 0)); // Dec 26, 2026
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
      if (init?.method === "POST" || init?.method === "PUT") {
        sent.push({ method: init.method, url, body: JSON.parse(String(init.body)) });
        return failWith ? json(failWith.body, failWith.status) : json({ ...EXISTING, id: 99 }, 201);
      }
      if (url === "/api/organizations") return listsArrive.then(() => json(ORGS));
      if (url === "/api/contacts") return listsArrive.then(() => json(CONTACTS));
      return json([]);
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(props: Partial<ComponentProps<typeof DealForm>> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <DealForm open onOpenChange={onOpenChange} {...props} />
    </QueryClientProvider>,
  );
  return { onOpenChange, user: userEvent.setup() };
}

const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`));
const waitForOptions = () =>
  waitFor(() => expect(within(field("Organization")).getAllByRole("option").length).toBeGreaterThan(1));

test("a new deal starts with the defaults (R5.7)", async () => {
  setup();
  await waitForOptions();
  expect(field("Stage")).toHaveValue("new");
  expect(field("Probability")).toHaveValue("10");
  expect(field("Close date")).toHaveValue("2027-01-25");
  expect(field("Name")).toHaveValue("");
});

test("a deal added from a column starts at that stage with its probability", async () => {
  setup({ defaults: { stage: "proposal" } });
  await waitForOptions();
  expect(field("Stage")).toHaveValue("proposal");
  expect(field("Probability")).toHaveValue("50");
});

test("changing the stage replaces the probability, even after an earlier edit (R5.8)", async () => {
  const { user } = setup();
  await waitForOptions();
  await user.clear(field("Probability"));
  await user.type(field("Probability"), "33");
  await user.selectOptions(field("Stage"), "proposal");
  expect(field("Probability")).toHaveValue("50");
  await user.selectOptions(field("Stage"), "negotiation");
  expect(field("Probability")).toHaveValue("75");
});

test("a probability edited after the stage change is kept and sent (C19)", async () => {
  const { user } = setup();
  await waitForOptions();
  await user.type(field("Name"), "Big one");
  await user.selectOptions(field("Organization"), "Acme");
  await user.selectOptions(field("Main contact"), "Ann Archer");
  await user.type(field("Value"), "48500");
  await user.selectOptions(field("Stage"), "qualified");
  await user.clear(field("Probability"));
  await user.type(field("Probability"), "42");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].method).toBe("POST");
  expect(sent[0].body).toMatchObject({
    name: "Big one",
    organization_id: 1,
    contact_id: 10,
    stage: "qualified",
    value: 48500,
    probability: 42,
    close_date: "2027-01-25",
  });
});

test("required fields are marked (R5.2)", async () => {
  setup();
  await waitForOptions();
  for (const label of ["Name", "Organization", "Main contact", "Stage", "Close date", "Value", "Probability"]) {
    expect(
      screen.getByText(new RegExp(`^${label}`), { selector: "label" }).querySelector('[aria-hidden="true"]'),
    ).not.toBeNull();
  }
});

test("saving with required fields empty keeps the dialog open and says what is wrong", async () => {
  const { user, onOpenChange } = setup();
  await waitForOptions();
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect((await screen.findAllByText("This field is required")).length).toBeGreaterThanOrEqual(4);
  expect(onOpenChange).not.toHaveBeenCalled();
  expect(sent).toHaveLength(0);
});

test("a 422 from the server is shown next to the field", async () => {
  failWith = {
    status: 422,
    body: {
      detail: [{ loc: ["body", "value"], msg: "Enter a whole number from 0 to 100,000,000", type: "value_error" }],
    },
  };
  const { user } = setup({ deal: EXISTING });
  await waitForOptions();
  await user.click(screen.getByRole("button", { name: "Save" }));
  const message = await screen.findByText("Enter a whole number from 0 to 100,000,000");
  expect(message.closest("div")).toContainElement(field("Value"));
});

test("gaps are marked when a deal has no organization or main contact (R5.6)", async () => {
  const { user } = setup({
    deal: { ...EXISTING, organization_id: null, organization_name: null, contact_id: null, contact_name: null },
  });
  await waitForOptions();
  expect(screen.getByText("No organization. Choose one to save.")).toBeInTheDocument();
  expect(screen.getByText("No main contact. Choose one to save.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findAllByText("This field is required")).toHaveLength(2);
  expect(sent).toHaveLength(0);
});

test("contacts are limited to the chosen organization until 'Show all contacts' is on (C6)", async () => {
  const { user } = setup();
  await waitForOptions();
  const contacts = () =>
    within(field("Main contact"))
      .getAllByRole("option")
      .map((o) => o.textContent);
  expect(contacts()).toEqual(["Choose an organization first"]);
  await user.selectOptions(field("Organization"), "Acme");
  expect(contacts()).toEqual(["Choose a contact", "Ann Archer", "Bob Baker"]);
  await user.click(screen.getByRole("switch", { name: "Show all contacts" }));
  expect(contacts()).toEqual(["Choose a contact", "Ann Archer", "Bob Baker", "Cy Carter"]);
  await user.click(screen.getByRole("switch", { name: "Show all contacts" }));
  await user.selectOptions(field("Main contact"), "Ann Archer");
  await user.selectOptions(field("Organization"), "Globex");
  expect(field("Main contact")).toHaveValue(""); // Ann doesn't work at Globex
});

test("choosing Won or Lost fills in today's close date, which can still be changed (C23)", async () => {
  const { user } = setup({ deal: EXISTING });
  await waitForOptions();
  expect(field("Close date")).toHaveValue("2027-02-01");
  await user.selectOptions(field("Stage"), "won");
  expect(field("Close date")).toHaveValue("2026-12-26");
  expect(field("Probability")).toHaveValue("100");
  fireEvent.change(field("Close date"), { target: { value: "2026-12-20" } });
  expect(field("Close date")).toHaveValue("2026-12-20");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({ method: "PUT", url: "/api/deals/7" });
  expect(sent[0].body).toMatchObject({ stage: "won", close_date: "2026-12-20", probability: 100 });
});

test("choosing Lost opens the reason dialog, and Cancel puts the stage back (C24)", async () => {
  const { user } = setup({ deal: EXISTING });
  await waitForOptions();
  await user.selectOptions(field("Stage"), "lost");
  const ask = await screen.findByRole("dialog", { name: "Mark as lost" });
  await user.click(within(ask).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Mark as lost" })).toBeNull());
  expect(field("Stage")).toHaveValue("proposal");
  expect(field("Probability")).toHaveValue("50");
  expect(field("Close date")).toHaveValue("2027-02-01");
  expect(screen.queryByLabelText("Lost reason")).toBeNull();
});

test("Mark as lost sets the stage and fills the reason field, which stays editable (C24)", async () => {
  const { user } = setup({ deal: EXISTING });
  await waitForOptions();
  await user.selectOptions(field("Stage"), "lost");
  const ask = await screen.findByRole("dialog", { name: "Mark as lost" });
  await user.type(within(ask).getByLabelText(/Why was it lost/), "Went with a rival");
  await user.click(within(ask).getByRole("button", { name: "Mark as lost" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Mark as lost" })).toBeNull());
  expect(field("Stage")).toHaveValue("lost");
  expect(field("Probability")).toHaveValue("0");
  expect(field("Close date")).toHaveValue("2026-12-26");
  const reason = field("Lost reason");
  expect(reason).toHaveValue("Went with a rival");
  await user.type(reason, " and a lower price");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].body).toMatchObject({ stage: "lost", lost_reason: "Went with a rival and a lower price" });
});

test("an existing lost deal shows its reason, editable", async () => {
  const { user } = setup({ deal: { ...EXISTING, stage: "lost", probability: 0, lost_reason: "Budget" } });
  await waitForOptions();
  expect(field("Lost reason")).toHaveValue("Budget");
  await user.clear(field("Lost reason"));
  await user.type(field("Lost reason"), "Timing");
  expect(field("Lost reason")).toHaveValue("Timing");
});

test("switching 'Show all contacts' off drops a contact from another organization", async () => {
  const { user } = setup({ defaults: { organization_id: 1 } });
  await waitForOptions();
  await user.type(field("Name"), "Cross deal");
  await user.click(screen.getByRole("switch", { name: "Show all contacts" }));
  await user.selectOptions(field("Main contact"), "Cy Carter");
  await user.click(screen.getByRole("switch", { name: "Show all contacts" }));
  expect(field("Main contact")).toHaveValue("");
  await user.type(field("Value"), "100");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("This field is required")).toBeInTheDocument();
  expect(sent).toHaveLength(0);
});

test("switching 'Show all contacts' off keeps a contact at the deal's organization", async () => {
  const { user } = setup({ deal: EXISTING });
  await waitForOptions();
  await user.click(screen.getByRole("switch", { name: "Show all contacts" }));
  await user.click(screen.getByRole("switch", { name: "Show all contacts" }));
  expect(field("Main contact")).toHaveValue("10");
});

test("the selects show the deal's values when the lists arrive after the form opens", async () => {
  let release!: () => void;
  listsArrive = new Promise((resolve) => (release = resolve));
  setup({ deal: { ...EXISTING, contact_id: 12, contact_name: "Cy Carter" } });
  release();
  await waitForOptions();
  await waitFor(() => expect(field("Main contact")).toHaveValue("12"));
  expect(field("Organization")).toHaveValue("1");
  expect(screen.getByRole("switch", { name: "Show all contacts" })).toBeChecked();
});
