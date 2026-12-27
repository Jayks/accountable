import * as Tooltip from "@radix-ui/react-tooltip";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";

import { DataTable, type TableColumn } from "./DataTable";

type Row = { id: number; name: string; city: string };
const ROWS: Row[] = [
  { id: 1, name: "Bravo", city: "Oslo" },
  { id: 2, name: "alpha", city: "Lima" },
  { id: 3, name: "Charlie", city: "Oslo" },
];
const columns: TableColumn<Row>[] = [
  { id: "name", header: "Name", accessorFn: (r) => r.name.toLowerCase(), cell: ({ row }) => row.original.name },
  { id: "city", header: "City", accessorFn: (r) => r.city.toLowerCase(), cell: ({ row }) => row.original.city },
];

function setup(rows: Row[] = ROWS, extra: Partial<React.ComponentProps<typeof DataTable<Row>>> = {}, url = "/") {
  return render(
    <Tooltip.Provider>
      <MemoryRouter initialEntries={[url]}>
        <DataTable<Row>
          rows={rows}
          isLoading={false}
          isError={false}
          onRetry={() => {}}
          columns={columns}
          noun="thing"
          getId={(r) => r.id}
          searchText={(r) => `${r.name} ${r.city}`}
          defaultSort={{ id: "name" }}
          openPath={(r) => `/things/${r.id}`}
          onEdit={() => {}}
          onDelete={() => {}}
          onNew={() => {}}
          newLabel="New thing"
          emptyMessage="No things yet."
          {...extra}
        />
      </MemoryRouter>
    </Tooltip.Provider>,
  );
}

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[0].textContent);

test("search filters case-insensitively", async () => {
  setup();
  await userEvent.type(screen.getByRole("searchbox", { name: "Search things" }), "OSLO");
  expect(names()).toEqual(["Bravo", "Charlie"]);
  await userEvent.clear(screen.getByRole("searchbox"));
  await userEvent.type(screen.getByRole("searchbox"), "ALPH");
  expect(names()).toEqual(["alpha"]);
});

test("rows start in the default sort and a heading toggles it with an arrow", async () => {
  setup();
  const header = screen.getByRole("columnheader", { name: "Name" });
  expect(names()).toEqual(["alpha", "Bravo", "Charlie"]);
  expect(header).toHaveAttribute("aria-sort", "ascending");
  await userEvent.click(within(header).getByRole("button"));
  expect(header).toHaveAttribute("aria-sort", "descending");
  expect(names()).toEqual(["Charlie", "Bravo", "alpha"]);
  expect(header.querySelector("svg")).not.toBeNull();
  await userEvent.click(within(screen.getByRole("columnheader", { name: "City" })).getByRole("button"));
  expect(screen.getByRole("columnheader", { name: "City" })).toHaveAttribute("aria-sort", "ascending");
  expect(header).toHaveAttribute("aria-sort", "none");
});

test("the sort comes from the URL", () => {
  setup(ROWS, {}, "/?sort=-name");
  expect(names()).toEqual(["Charlie", "Bravo", "alpha"]);
});

test("the count reads '8 of 42 contacts' while filtered", async () => {
  const many = Array.from({ length: 42 }, (_, i) => ({
    id: i + 1,
    name: i < 8 ? `Match ${i}` : `Other ${i}`,
    city: "X",
  }));
  setup(many, { noun: "contact" });
  expect(screen.getByText("42 contacts")).toBeInTheDocument();
  await userEvent.type(screen.getByRole("searchbox"), "match");
  expect(screen.getByText("8 of 42 contacts")).toBeInTheDocument();
});

test("a filter from outside also changes the count", () => {
  setup(ROWS, { rowFilter: (r) => r.city === "Oslo", filterActive: true });
  expect(screen.getByText("2 of 3 things")).toBeInTheDocument();
});

test("a search with no results says so, and an empty table offers the New button", async () => {
  const { unmount } = setup();
  await userEvent.type(screen.getByRole("searchbox"), "zzz");
  expect(screen.getByText("No things match “zzz”.")).toBeInTheDocument();
  unmount();
  setup([]);
  expect(screen.getByText("No things yet.")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "New thing" })).toHaveLength(2); // toolbar and empty state
});

test("a single row reads '1 thing'", () => {
  setup([ROWS[0]]);
  expect(screen.getByText("1 thing")).toBeInTheDocument();
});

test("a sort in the URL that names no column falls back to the default, with no console error (R12.1)", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    setup(ROWS, {}, "/?sort=-bogus");
    expect(names()).toEqual(["alpha", "Bravo", "Charlie"]);
    expect(error).not.toHaveBeenCalled();
  } finally {
    error.mockRestore();
  }
});
