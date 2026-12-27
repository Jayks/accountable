import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router";

import { renderScreen } from "../test-utils";
import { DataTable, FilterChip, type TableColumn } from "./DataTable";

type Row = { id: number; name: string; city: string; size: number };
const ROWS: Row[] = [
  { id: 1, name: "Bravo", city: "Oslo", size: 30 },
  { id: 2, name: "Alpha", city: "Lima", size: 5 },
  { id: 3, name: "Charlie", city: "Oslo", size: 12 },
];

const columns: TableColumn<Row>[] = [
  { accessorKey: "name", header: "Name", cell: ({ row }) => <a href={`#${row.original.id}`}>{row.original.name}</a> },
  { accessorKey: "city", header: "City" },
  { accessorKey: "size", header: "Size", meta: { align: "right" } },
];

function WhereAmI() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

type Extra = Partial<React.ComponentProps<typeof DataTable<Row>>>;

function setup(extra: Extra = {}, route = "/things") {
  const handlers = { onEdit: vi.fn(), onDelete: vi.fn(), onNew: vi.fn(), onRetry: vi.fn() };
  renderScreen(
    <>
      <DataTable<Row>
        rows={ROWS}
        isLoading={false}
        isError={false}
        columns={columns}
        noun="thing"
        getId={(r) => r.id}
        searchText={(r) => `${r.name} ${r.city}`}
        defaultSort={{ id: "name" }}
        openPath={(r) => `/things/${r.id}`}
        newLabel="New thing"
        emptyMessage="No things yet."
        {...handlers}
        {...extra}
      />
      <WhereAmI />
    </>,
    { route },
  );
  return handlers;
}

const location = () => screen.getByTestId("location").textContent;
const firstCells = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[0].textContent);

test("clicking a row opens its record", async () => {
  setup();
  await userEvent.click(screen.getByRole("cell", { name: "Lima" }));
  expect(location()).toBe("/things/2");
});

test("Edit and Delete act on their row without opening it", async () => {
  const { onEdit, onDelete } = setup();
  const row = screen.getByRole("row", { name: /Charlie/ });
  await userEvent.click(within(row).getByRole("button", { name: "Edit thing" }));
  expect(onEdit).toHaveBeenCalledWith(ROWS[2]);
  await userEvent.click(within(row).getByRole("button", { name: "Delete thing" }));
  expect(onDelete).toHaveBeenCalledWith(ROWS[2]);
  expect(location()).toBe("/things");
});

test("a link inside a row follows the link rather than opening the row", async () => {
  setup();
  await userEvent.click(screen.getByRole("link", { name: "Bravo" }));
  expect(location()).toBe("/things");
});

test("the New button in the toolbar calls onNew", async () => {
  const { onNew } = setup();
  await userEvent.click(screen.getByRole("button", { name: "New thing" }));
  expect(onNew).toHaveBeenCalledOnce();
});

test("columns keyed by their field sort from the URL and write the sort back", async () => {
  setup({}, "/things?sort=-size");
  expect(firstCells()).toEqual(["Bravo", "Charlie", "Alpha"]);
  await userEvent.click(within(screen.getByRole("columnheader", { name: "City" })).getByRole("button"));
  expect(location()).toBe("/things?sort=city");
  expect(firstCells()).toEqual(["Alpha", "Bravo", "Charlie"]);
});

test("a right-aligned column lines up its heading and its cells", () => {
  setup();
  const header = screen.getByRole("columnheader", { name: "Size" });
  const cell = screen.getByRole("cell", { name: "30" });
  expect(header.className).toBe(cell.className.split(" ").at(-1));
  expect(screen.getByRole("columnheader", { name: "City" }).className).toBe("");
});

test("searching writes the text to the URL and clearing it takes it out", async () => {
  setup();
  const box = screen.getByRole("searchbox", { name: "Search things" });
  await userEvent.type(box, "os");
  expect(location()).toBe("/things?q=os");
  await userEvent.clear(box);
  expect(location()).toBe("/things");
  expect(firstCells()).toHaveLength(3);
});

test("filters from outside that match nothing say so", () => {
  setup({ rowFilter: () => false, filterActive: true, filters: <span>Only big ones</span> });
  expect(screen.getByText("Only big ones")).toBeInTheDocument();
  expect(screen.getByText("No things match these filters.")).toBeInTheDocument();
  expect(screen.getByText("0 of 3 things")).toBeInTheDocument();
});

test("while loading, the table shows placeholder rows and no count", () => {
  setup({ rows: undefined, isLoading: true });
  expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.queryByText(/\d+ things?/)).toBeNull();
});

test("a failed load offers Retry", async () => {
  const { onRetry } = setup({ rows: undefined, isError: true });
  expect(screen.getByRole("alert")).toHaveTextContent("This page couldn't load.");
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(onRetry).toHaveBeenCalledOnce();
});

test("the New button in an empty table calls onNew", async () => {
  const { onNew } = setup({ rows: [] });
  const buttons = screen.getAllByRole("button", { name: "New thing" });
  await userEvent.click(buttons[1]);
  expect(onNew).toHaveBeenCalledOnce();
});

test("a filter chip shows its count and whether it's on", async () => {
  const onClick = vi.fn();
  renderScreen(
    <>
      <FilterChip label="Open" count={4} active onClick={onClick} />
      <FilterChip label="All" active={false} onClick={() => {}} />
    </>,
  );
  const open = screen.getByRole("button", { name: /^Open\s*4$/ });
  expect(open).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
  await userEvent.click(open);
  expect(onClick).toHaveBeenCalledOnce();
});
