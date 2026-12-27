import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ActivityForm } from "./ActivityForm";

const CONTACTS = [
  { id: 10, name: "Ann Archer", organization_id: 1 },
  { id: 12, name: "Cy Carter", organization_id: 2 },
];
const DEALS = [
  { id: 1, name: "Acme renewal", organization_id: 1, contact_id: 10, stage: "proposal" },
  { id: 2, name: "Acme upsell", organization_id: 1, contact_id: null, stage: "new" },
  { id: 3, name: "Acme old", organization_id: 1, contact_id: null, stage: "won" },
  { id: 4, name: "Globex pilot", organization_id: 2, contact_id: 12, stage: "new" },
];

let sent: { method: string; url: string; body: Record<string, unknown> }[] = [];

beforeEach(() => {
  sent = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
      if (init?.method === "POST" || init?.method === "PUT") {
        sent.push({ method: init.method, url, body: JSON.parse(String(init.body)) });
        return json({ id: 1 }, 201);
      }
      if (url === "/api/contacts") return json(CONTACTS);
      if (url === "/api/deals") return json(DEALS);
      return json([]);
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function setup(props: Partial<Parameters<typeof ActivityForm>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ActivityForm open onOpenChange={vi.fn()} {...props} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe("ActivityForm", () => {
  it("won't save with neither a contact nor a deal, and explains why", async () => {
    const user = setup();
    await user.type(screen.getByLabelText(/Description/), "Hello");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Choose a contact or a deal")).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it("starts as a Note and lets you pick Call or Email", async () => {
    const user = setup({ from: { contactId: 10 } });
    expect(screen.getByRole("radio", { name: "Note" })).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByRole("radio", { name: "Call" }));
    expect(screen.getByRole("radio", { name: "Call" })).toHaveAttribute("aria-checked", "true");
  });

  it("from a contact: prefills them and offers their deals and open deals at their organization", async () => {
    setup({ from: { contactId: 10 } });
    const deal = screen.getByLabelText("Deal");
    await waitFor(() =>
      expect(
        within(deal)
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["No deal", "Acme renewal", "Acme upsell"]),
    );
    expect(screen.getByLabelText("Contact")).toHaveValue("10");
  });

  it("from a contact: still shows them when the contacts list arrives after the deals", async () => {
    let release!: () => void;
    const late = new Promise<void>((resolve) => (release = resolve));
    const fetchNow = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/contacts") await late;
        return fetchNow(url, init);
      }),
    );
    setup({ from: { contactId: 10 } });
    await waitFor(() => expect(within(screen.getByLabelText("Deal")).getAllByRole("option").length).toBeGreaterThan(1));
    release();
    await waitFor(() => expect(screen.getByLabelText("Contact")).toHaveValue("10"));
  });

  it("keeps what was typed when the contacts and deals lists arrive late", async () => {
    let release!: () => void;
    const late = new Promise<void>((resolve) => (release = resolve));
    const fetchNow = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/contacts" || url === "/api/deals") await late;
        return fetchNow(url, init);
      }),
    );
    const user = setup({ from: { dealId: 1 } });
    await user.type(screen.getByLabelText(/Description/), "Typed before the lists came");
    await user.click(screen.getByRole("radio", { name: "Call" }));
    release();
    await waitFor(() => expect(screen.getByLabelText("Contact")).toHaveValue("10"));
    expect(screen.getByLabelText("Deal")).toHaveValue("1");
    expect(screen.getByLabelText(/Description/)).toHaveValue("Typed before the lists came");
    expect(screen.getByRole("radio", { name: "Call" })).toHaveAttribute("aria-checked", "true");
  });

  it("from a deal: brings its main contact along", async () => {
    setup({ from: { dealId: 1 } });
    await waitFor(() => expect(screen.getByLabelText("Contact")).toHaveValue("10"));
    expect(screen.getByLabelText("Deal")).toHaveValue("1");
  });

  it("date and time default to now (R6.1)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 26, 14, 35));
    try {
      setup({ from: { contactId: 10 } });
      expect(screen.getByLabelText(/Date and time/)).toHaveValue("2026-12-26T14:35");
    } finally {
      vi.useRealTimers();
    }
  });

  it("from a deal: the main contact can be cleared, and it saves for the deal alone (R6.2)", async () => {
    const user = setup({ from: { dealId: 1 } });
    await waitFor(() => expect(screen.getByLabelText("Contact")).toHaveValue("10"));
    await user.selectOptions(screen.getByLabelText("Contact"), "");
    expect(screen.getByLabelText("Contact")).toHaveValue("");
    await user.type(screen.getByLabelText(/Description/), "Called the office");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({ contact_id: null, deal_id: 1 });
  });

  it("saves a note for a contact with its follow-up date", async () => {
    const user = setup({ from: { contactId: 10 } });
    await user.type(screen.getByLabelText(/Description/), "Sent the quote");
    await user.type(screen.getByLabelText("Follow up on"), "2027-01-05");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].url).toBe("/api/activities");
    expect(sent[0].body).toMatchObject({
      type: "note",
      description: "Sent the quote",
      contact_id: 10,
      deal_id: null,
      follow_up_date: "2027-01-05",
    });
  });
});
