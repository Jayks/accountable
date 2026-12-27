import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useQuery } from "@tanstack/react-query";

import { mockApi, renderScreen, respond } from "../test-utils";
import { api } from "./api";
import { DeleteDialog } from "./DeleteDialog";

const NORTHWIND = { id: 7, name: "Northwind Freight" };

function setup(props: Partial<React.ComponentProps<typeof DeleteDialog>> = {}) {
  const onClose = vi.fn();
  const onDeleted = vi.fn();
  renderScreen(
    <DeleteDialog
      kind="organization"
      resource="organizations"
      record={NORTHWIND}
      onClose={onClose}
      onDeleted={onDeleted}
      {...props}
    />,
  );
  return { onClose, onDeleted };
}

test("the dialog lists what deleting affects, from the backend's preview", async () => {
  const calls = mockApi({ "GET /api/organizations/7/delete-preview": { contacts: 2, deals: 1, activities: 3 } });
  setup();
  expect(screen.getByRole("dialog", { name: "Delete Northwind Freight?" })).toBeInTheDocument();
  expect(screen.getByText("Checking what this affects…")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  expect(await screen.findByText("2 contacts and 1 deal will be left with no organization.")).toBeInTheDocument();
  expect(screen.getByText("3 activities will be deleted because they're linked to nothing else.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
  expect(calls.map((c) => c.path)).toContain("/api/organizations/7/delete-preview");
});

test("with no record the dialog stays closed and asks nothing", () => {
  const calls = mockApi({});
  setup({ record: null });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(calls).toHaveLength(0);
});

test("Delete removes the record, says so, closes, and refetches what's on screen", async () => {
  let dashboardLoads = 0;
  const calls = mockApi({
    "GET /api/organizations/7/delete-preview": { contacts: 0, deals: 0 },
    "DELETE /api/organizations/7": respond(204),
    "GET /api/dashboard": () => ({ loads: ++dashboardLoads }),
  });
  function Watcher() {
    const query = useQuery({ queryKey: ["dashboard"], queryFn: () => api<{ loads: number }>("/dashboard") });
    return <p>Loads: {query.data?.loads ?? 0}</p>;
  }
  const onClose = vi.fn();
  const onDeleted = vi.fn();
  renderScreen(
    <>
      <Watcher />
      <DeleteDialog
        kind="organization"
        resource="organizations"
        record={NORTHWIND}
        onClose={onClose}
        onDeleted={onDeleted}
      />
    </>,
  );
  expect(await screen.findByText("Loads: 1")).toBeInTheDocument();
  await screen.findByText("This can't be undone.");
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Organization deleted")).toBeInTheDocument();
  expect(onDeleted).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalledOnce();
  expect(await screen.findByText("Loads: 2")).toBeInTheDocument();
  expect(calls.some((c) => c.method === "DELETE" && c.path === "/api/organizations/7")).toBe(true);
});

test("a delete works without an onDeleted callback", async () => {
  mockApi({
    "GET /api/contacts/3/delete-preview": { deals: 0 },
    "DELETE /api/contacts/3": respond(204),
  });
  const onClose = vi.fn();
  renderScreen(<DeleteDialog kind="contact" resource="contacts" record={{ id: 3, name: "Nora" }} onClose={onClose} />);
  await screen.findByText("This can't be undone.");
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Contact deleted")).toBeInTheDocument();
  expect(onClose).toHaveBeenCalledOnce();
});

test("a delete that fails says so and keeps the dialog open", async () => {
  mockApi({
    "GET /api/deals/5/delete-preview": { activities: 0 },
    "DELETE /api/deals/5": respond(500, { detail: "boom" }),
  });
  const { onClose, onDeleted } = setup({ kind: "deal", resource: "deals", record: { id: 5, name: "Renewal" } });
  await screen.findByText("This can't be undone.");
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Couldn't delete the deal. Try again.")).toBeInTheDocument();
  expect(onClose).not.toHaveBeenCalled();
  expect(onDeleted).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "Delete Renewal?" })).toBeInTheDocument();
});

test("a record that's already gone says so, and Delete stays off", async () => {
  mockApi({ "GET /api/contacts/3/delete-preview": respond(404, { detail: "Not found" }) });
  setup({ kind: "contact", resource: "contacts", record: { id: 3, name: "Nora" } });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "This contact no longer exists. Close this and refresh the page.",
  );
  expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
});

test("a preview that fails for another reason asks to try again", async () => {
  mockApi({ "GET /api/organizations/7/delete-preview": respond(500, { detail: "boom" }) });
  setup();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn't check what deleting this organization affects. Close this and try again.",
  );
  expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
});

test("Cancel closes without deleting", async () => {
  const calls = mockApi({ "GET /api/organizations/7/delete-preview": { contacts: 0, deals: 0 } });
  const { onClose } = setup();
  await screen.findByText("This can't be undone.");
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onClose).toHaveBeenCalledOnce();
  expect(calls.some((c) => c.method === "DELETE")).toBe(false);
});
