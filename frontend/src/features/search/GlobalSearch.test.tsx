import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router";

import { mockApi, renderScreen, respond } from "../../test-utils";
import type { SearchResults } from "./api";
import { GlobalSearch } from "./GlobalSearch";

const RESULTS: SearchResults = {
  organizations: [
    { id: 1, name: "Northwind Freight", industry: "Logistics" },
    { id: 2, name: "Northgate", industry: null },
  ],
  contacts: [
    { id: 3, name: "Nora Patel", organization_name: "Northwind Freight" },
    { id: 4, name: "Nils Berg", organization_name: null },
  ],
  deals: [
    { id: 5, name: "North fleet renewal", stage: "proposal", value: 48000, organization_name: "Northwind Freight" },
    { id: 6, name: "North pilot", stage: "new", value: 900, organization_name: null },
  ],
};

const EMPTY: SearchResults = { organizations: [], contacts: [], deals: [] };

function WhereAmI() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}</p>;
}

function setup() {
  renderScreen(
    <>
      <GlobalSearch />
      <WhereAmI />
    </>,
  );
  return screen.getByRole("searchbox", { name: "Search organizations, contacts and deals" });
}

const location = () => screen.getByTestId("location").textContent;

test("typing shows matching organizations, contacts and deals in groups, with context", async () => {
  const calls = mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "nor");

  const orgs = await screen.findByRole("region", { name: "Organizations" });
  expect(within(orgs).getByRole("link", { name: /Northwind Freight\s*Logistics/ })).toHaveAttribute(
    "href",
    "/organizations/1",
  );
  expect(within(orgs).getByRole("link", { name: /Northgate\s*Organization/ })).toBeInTheDocument();

  const contacts = screen.getByRole("region", { name: "Contacts" });
  expect(within(contacts).getByRole("link", { name: /Nora Patel\s*Northwind Freight/ })).toHaveAttribute(
    "href",
    "/contacts/3",
  );
  expect(within(contacts).getByRole("link", { name: /Nils Berg\s*No organization/ })).toBeInTheDocument();

  const deals = screen.getByRole("region", { name: "Deals" });
  expect(within(deals).getByRole("link", { name: /North fleet renewal/ })).toHaveTextContent(
    /Proposal · \$?48K · Northwind Freight/,
  );
  const pilot = within(deals).getByRole("link", { name: /North pilot/ });
  expect(pilot).toHaveTextContent(/New · \$?900$/);
  expect(pilot).toHaveAttribute("href", "/deals/6");

  expect(calls.at(-1)).toMatchObject({ path: "/api/search", search: "?q=nor" });
});

test("the search waits for typing to stop and sends one query for the whole text", async () => {
  const calls = mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "north wind");
  await screen.findByRole("region", { name: "Organizations" });
  const searches = calls.filter((c) => c.path === "/api/search");
  expect(searches.at(-1)?.search).toBe("?q=north%20wind");
  expect(searches.length).toBeLessThan("north wind".length);
});

test("while the answer is on its way the results say Searching", async () => {
  const waiting: ((value: SearchResults) => void)[] = [];
  mockApi({ "GET /api/search": () => new Promise<SearchResults>((resolve) => waiting.push(resolve)) });
  const box = setup();
  await userEvent.type(box, "nor");
  expect(await screen.findByText("Searching…")).toBeInTheDocument();
  await waitFor(() => expect(waiting.length).toBeGreaterThan(0));
  expect(screen.getByText("Searching…")).toBeInTheDocument();
  waiting.forEach((resolve) => resolve(RESULTS));
  expect(await screen.findByRole("region", { name: "Organizations" })).toBeInTheDocument();
  expect(screen.queryByText("Searching…")).toBeNull();
});

test("a search with nothing found says No matches", async () => {
  mockApi({ "GET /api/search": EMPTY });
  const box = setup();
  await userEvent.type(box, "zzz");
  expect(await screen.findByText("No matches")).toBeInTheDocument();
  expect(screen.queryByRole("link")).toBeNull();
});

test("only groups with matches are shown", async () => {
  mockApi({ "GET /api/search": { ...EMPTY, contacts: RESULTS.contacts } });
  const box = setup();
  await userEvent.type(box, "ni");
  expect(await screen.findByRole("region", { name: "Contacts" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Organizations" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Deals" })).toBeNull();
});

test("a search that fails says so", async () => {
  mockApi({ "GET /api/search": respond(500, { detail: "boom" }) });
  const box = setup();
  await userEvent.type(box, "nor");
  expect(await screen.findByText("Search isn't working right now. Try again.")).toBeInTheDocument();
  expect(screen.queryByText("Searching…")).toBeNull();
});

test("blank text sends no search and shows no results", async () => {
  const calls = mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "   ");
  await userEvent.click(box);
  expect(screen.queryByText("Searching…")).toBeNull();
  expect(calls.filter((c) => c.path === "/api/search")).toHaveLength(0);
});

test("Enter opens the first result and clears the search", async () => {
  mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "nor");
  await screen.findByRole("region", { name: "Organizations" });
  await userEvent.keyboard("{Enter}");
  expect(location()).toBe("/organizations/1");
  expect(box).toHaveValue("");
  expect(screen.queryByRole("region", { name: "Organizations" })).toBeNull();
});

test("Enter with no results stays put", async () => {
  mockApi({ "GET /api/search": EMPTY });
  const box = setup();
  await userEvent.type(box, "zzz");
  await screen.findByText("No matches");
  await userEvent.keyboard("{Enter}");
  expect(location()).toBe("/");
  expect(box).toHaveValue("zzz");
});

test("clicking a result opens it and clears the search", async () => {
  mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "nor");
  await userEvent.click(await screen.findByRole("link", { name: /Nora Patel/ }));
  expect(location()).toBe("/contacts/3");
  expect(box).toHaveValue("");
  expect(screen.queryByRole("link", { name: /Nora Patel/ })).toBeNull();
});

test("Escape in the box clears the search", async () => {
  mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "nor");
  await screen.findByRole("region", { name: "Organizations" });
  await userEvent.keyboard("{Escape}");
  expect(box).toHaveValue("");
  expect(screen.queryByRole("region", { name: "Organizations" })).toBeNull();
});

test("the arrow keys move between the box and the results", async () => {
  mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "nor");
  await screen.findByRole("region", { name: "Organizations" });
  const links = screen.getAllByRole("link");
  expect(links).toHaveLength(6);

  await userEvent.keyboard("{ArrowDown}");
  expect(links[0]).toHaveFocus();
  await userEvent.keyboard("{ArrowDown}");
  expect(links[1]).toHaveFocus();
  await userEvent.keyboard("{ArrowUp}");
  expect(links[0]).toHaveFocus();
  await userEvent.keyboard("{ArrowUp}");
  expect(box).toHaveFocus();
  expect(box).toHaveValue("nor");
});

test("ArrowDown on the last result stays on it", async () => {
  mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "nor");
  await screen.findByRole("region", { name: "Organizations" });
  const links = screen.getAllByRole("link");
  links[5].focus();
  await userEvent.keyboard("{ArrowDown}");
  expect(links[5]).toHaveFocus();
});

test("Escape in the results clears the search and goes back to the box", async () => {
  mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "nor");
  await screen.findByRole("region", { name: "Organizations" });
  await userEvent.keyboard("{ArrowDown}");
  await userEvent.keyboard("{Escape}");
  expect(box).toHaveFocus();
  expect(box).toHaveValue("");
  expect(screen.queryByRole("link")).toBeNull();
});

test("other keys in the results do nothing", async () => {
  mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "nor");
  await screen.findByRole("region", { name: "Organizations" });
  await userEvent.keyboard("{ArrowDown}");
  await userEvent.keyboard("{Shift}");
  expect(screen.getAllByRole("link")[0]).toHaveFocus();
  expect(box).toHaveValue("nor");
});

test("clicking elsewhere closes the results, and focusing the box opens them again", async () => {
  mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.type(box, "nor");
  await screen.findByRole("region", { name: "Organizations" });

  await userEvent.click(box);
  expect(screen.getByRole("region", { name: "Organizations" })).toBeInTheDocument();

  await userEvent.click(screen.getByTestId("location"));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Organizations" })).toBeNull());
  expect(box).toHaveValue("nor");

  box.blur();
  await userEvent.click(box);
  expect(await screen.findByRole("region", { name: "Organizations" })).toBeInTheDocument();
});

test("ArrowDown with the results closed does nothing", async () => {
  const calls = mockApi({ "GET /api/search": RESULTS });
  const box = setup();
  await userEvent.click(box);
  await userEvent.keyboard("{ArrowDown}");
  expect(box).toHaveFocus();
  expect(screen.queryByRole("link")).toBeNull();
  expect(calls).toHaveLength(0);
});
