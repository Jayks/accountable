import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";

import type { Contact } from "./api";
import { ContactForm } from "./ContactForm";

const ORGS = [
  { id: 1, name: "Acme", contact_count: 1 },
  { id: 2, name: "Globex", contact_count: 0 },
];
const EXISTING = {
  id: 10,
  name: "Ann Archer",
  email: "ann@acme.com",
  organization_id: 2,
  phone: null,
  job_title: null,
  status: "lead",
} as unknown as Contact;

afterEach(() => vi.unstubAllGlobals());

test("the organization shows once the list arrives after the form opens", async () => {
  let release!: () => void;
  const listArrives = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const json = (data: unknown) =>
        new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
      if (url === "/api/organizations") return listArrives.then(() => json(ORGS));
      return json([]);
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ContactForm open onOpenChange={() => {}} contact={EXISTING} />
    </QueryClientProvider>,
  );
  const org = () => screen.getByLabelText(/^Organization/);
  release();
  await waitFor(() => expect(within(org()).getAllByRole("option").length).toBeGreaterThan(1));
  await waitFor(() => expect(org()).toHaveValue("2"));
});
