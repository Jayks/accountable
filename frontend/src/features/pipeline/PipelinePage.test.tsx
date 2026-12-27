import type { DndContextProps, DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { queryClient } from "../../shared/api";
import { mockApi, renderScreen, respond } from "../../test-utils";
import type { Deal } from "../deals/api";
import type { StageKey } from "../deals/stages";
import { PipelinePage } from "./PipelinePage";
import styles from "./pipeline.module.css";

// jsdom does no layout, so a real drag can't find where it is. The board's DndContext is kept, and
// its props are caught here so a test can hand it the drag events dnd-kit would send.
const dnd = vi.hoisted(() => ({ props: null as DndContextProps | null }));
vi.mock("@dnd-kit/core", async (importOriginal) => {
  const core = await importOriginal<typeof import("@dnd-kit/core")>();
  return {
    ...core,
    DndContext: (props: DndContextProps) => {
      dnd.props = props;
      return <core.DndContext {...props} />;
    },
  };
});
const board = () => {
  if (!dnd.props) throw new Error("The board hasn't rendered");
  return dnd.props;
};

// Saturday, December 26, 2026: only Date is faked, so promises and timers run as usual.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 26, 9, 0));
  dnd.props = null;
});
afterEach(() => vi.useRealTimers());

const deal = (id: number, name: string, stage: StageKey, overrides: Partial<Deal> = {}): Deal => ({
  id,
  name,
  organization_id: 1,
  organization_name: "Acme",
  contact_id: 1,
  contact_name: "Ada Lovelace",
  stage,
  value: 10000,
  probability: 10,
  expected_revenue: 1000,
  close_date: "2027-01-30",
  lost_reason: null,
  position: 0,
  late: false,
  ...overrides,
});

const deals: Deal[] = [
  deal(1, "Alpha", "new"),
  deal(2, "Bravo", "new", { position: 1, value: 20000, expected_revenue: 2000 }),
  deal(3, "Charlie", "qualified", {
    value: 40000,
    probability: 25,
    expected_revenue: 10000,
    close_date: "2026-12-01",
    late: true,
  }),
  deal(4, "Delta", "won", { probability: 100, expected_revenue: 10000, close_date: "2026-12-10" }),
  deal(5, "Echo", "lost", { probability: 0, expected_revenue: 0, close_date: "2026-11-01", lost_reason: "Budget" }),
  deal(6, "Old win", "won", { close_date: "2026-01-01" }),
  deal(7, "Foxtrot", "negotiation", {
    organization_id: null,
    organization_name: null,
    contact_id: null,
    contact_name: null,
    probability: 75,
    expected_revenue: 7500,
  }),
];

const column = (name: string) => screen.getByRole("region", { name });
const cardNames = (name: string) =>
  [...column(name).querySelectorAll("[data-deal-id]")].map((c) => c.querySelector("a")?.textContent);

/** Opens the board on the given deals, and waits for it. */
async function openBoard(routes: Record<string, unknown> = {}) {
  const calls = mockApi({ "GET /api/deals": deals, ...routes });
  renderScreen(<PipelinePage />, { route: "/pipeline", path: "/pipeline" });
  await screen.findByRole("link", { name: "Alpha" });
  return calls;
}

type Over = { stage: StageKey; dealId?: number };

/** A drag event for deal `id`, over a column or a card, with the pointer at `clientY` (none: a keyboard drag). */
function dragEvent(id: number, over: Over | null, { clientY = 0, keyboard = false } = {}): DragEndEvent {
  return {
    active: {
      id: `card:${id}`,
      data: { current: { dealId: id } },
      rect: { current: { initial: null, translated: keyboard ? { top: clientY - 40, height: 80 } : null } },
    },
    over: over && {
      id: over.dealId ? `card:${over.dealId}` : `col:${over.stage}`,
      rect: { top: 100, height: 80, left: 0, width: 200, right: 200, bottom: 180 },
      data: { current: { type: over.dealId ? "card" : "container", stage: over.stage, dealId: over.dealId } },
      disabled: false,
    },
    activatorEvent: keyboard ? new KeyboardEvent("keydown") : { clientY },
    delta: { x: 0, y: 0 },
    collisions: null,
  } as unknown as DragEndEvent;
}

const drop = (event: DragEndEvent) => act(() => board().onDragEnd?.(event));
const moveOver = (event: DragEndEvent) => act(() => board().onDragMove?.(event));
const start = (id: number) => act(() => board().onDragStart?.({ active: { id: `card:${id}` } } as DragStartEvent));

describe("PipelinePage", () => {
  it("shows a loading state, then the open columns, the closed column and the totals", async () => {
    mockApi({ "GET /api/deals": deals });
    renderScreen(<PipelinePage />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    await screen.findByRole("link", { name: "Alpha" });
    expect(cardNames("New")).toEqual(["Alpha", "Bravo"]);
    expect(cardNames("Qualified")).toEqual(["Charlie"]);
    expect(cardNames("Proposal")).toEqual([]);
    expect(within(column("Proposal")).getByText("No deals")).toBeInTheDocument();
    expect(cardNames("Negotiation")).toEqual(["Foxtrot"]);
    expect(cardNames("Won")).toEqual(["Delta"]);
    expect(cardNames("Lost")).toEqual(["Echo"]);
    const summary = screen.getByLabelText("Open deals");
    expect(summary).toHaveTextContent("Open deals4");
    expect(summary).toHaveTextContent("Open value$80,000");
    expect(summary).toHaveTextContent("Expected revenue$20,500");
  });

  it("shows each column's count and totals, and the closed column's won and lost value", async () => {
    await openBoard();
    expect(within(column("New")).getByLabelText("2 deals")).toHaveTextContent("2");
    expect(column("New")).toHaveTextContent("Value$30K");
    expect(column("New")).toHaveTextContent("Expected$3K");
    const closed = screen.getByRole("region", { name: "Closed" });
    expect(closed).toHaveTextContent("Won$10K");
    expect(closed).toHaveTextContent("Lost$10K");
    expect(column("Won")).toHaveTextContent("Won · 1");
  });

  it("shows on each card its organization, contact, probability, close date and reason", async () => {
    await openBoard();
    const alpha = within(column("New")).getByRole("link", { name: "Alpha" }).closest("[data-deal-id]")!;
    expect(alpha).toHaveTextContent("Acme");
    expect(alpha).toHaveTextContent("AL");
    expect(alpha).toHaveTextContent("10%");
    expect(alpha).toHaveTextContent("Jan 30");
    expect(column("Qualified")).toHaveTextContent("Late · Dec 1");
    expect(column("Negotiation")).toHaveTextContent("No organization");
    expect(within(column("Negotiation")).getByTitle("No main contact")).toHaveTextContent("?");
    expect(column("Lost")).toHaveTextContent("Reason: Budget");
    expect(column("Won")).not.toHaveTextContent("%");
  });

  it("says when the pipeline couldn't load, and loads it again on Retry", async () => {
    let fail = true;
    mockApi({ "GET /api/deals": () => (fail ? respond(500) : deals) });
    renderScreen(<PipelinePage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("The pipeline couldn't load.");
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("link", { name: "Alpha" })).toBeInTheDocument();
  });

  it("opens the new deal form in New, or in the column it was added from", async () => {
    await openBoard({ "GET /api/organizations": [], "GET /api/contacts": [] });
    await userEvent.click(screen.getByRole("button", { name: "New deal" }));
    let dialog = await screen.findByRole("dialog", { name: "New deal" });
    expect(within(dialog).getByLabelText(/Stage/)).toHaveValue("new");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Add deal to Proposal" }));
    dialog = await screen.findByRole("dialog", { name: "New deal" });
    expect(within(dialog).getByLabelText(/Stage/)).toHaveValue("proposal");
  });

  it("opens a deal from the link on its card", async () => {
    await openBoard();
    await userEvent.click(screen.getByRole("link", { name: "Bravo" }));
    expect(await screen.findByText("Somewhere else")).toBeInTheDocument();
  });
});

describe("moving a deal on the board", () => {
  it("moves the card at once, sends the move, and reloads the board when it is saved", async () => {
    let save!: () => void;
    const calls = await openBoard({
      "POST /api/deals/1/move": () =>
        new Promise((resolve) => {
          save = () => resolve(deal(1, "Alpha", "qualified"));
        }),
    });
    await drop(dragEvent(1, { stage: "qualified" }));
    await waitFor(() => expect(cardNames("Qualified")).toEqual(["Charlie", "Alpha"]));
    expect(cardNames("New")).toEqual(["Bravo"]);
    expect(calls).toContainEqual(
      expect.objectContaining({ method: "POST", path: "/api/deals/1/move", body: { stage: "qualified", index: 1 } }),
    );
    const loads = calls.filter((c) => c.path === "/api/deals").length;
    save();
    await waitFor(() => expect(calls.filter((c) => c.path === "/api/deals").length).toBe(loads + 1));
  });

  it("drops before the card it is over, or after it when the pointer is below its middle", async () => {
    const calls = await openBoard({
      "POST /api/deals/1/move": deal(1, "Alpha", "qualified"),
      "POST /api/deals/2/move": deal(2, "Bravo", "qualified"),
    });
    await drop(dragEvent(1, { stage: "qualified", dealId: 3 }, { clientY: 110 }));
    await drop(dragEvent(2, { stage: "qualified", dealId: 3 }, { clientY: 170 }));
    await waitFor(() =>
      expect(calls.filter((c) => c.method === "POST").map((c) => c.body)).toEqual([
        { stage: "qualified", index: 0 },
        { stage: "qualified", index: 1 },
      ]),
    );
  });

  it("reads a keyboard drag's position from the lifted card", async () => {
    const calls = await openBoard({ "POST /api/deals/1/move": deal(1, "Alpha", "qualified") });
    await drop(dragEvent(1, { stage: "qualified", dealId: 3 }, { clientY: 170, keyboard: true }));
    await waitFor(() =>
      expect(calls).toContainEqual(expect.objectContaining({ body: { stage: "qualified", index: 1 } })),
    );
  });

  it("reorders within a column", async () => {
    const calls = await openBoard({ "POST /api/deals/2/move": () => new Promise(() => {}) });
    await drop(dragEvent(2, { stage: "new", dealId: 1 }, { clientY: 110 }));
    await waitFor(() => expect(cardNames("New")).toEqual(["Bravo", "Alpha"]));
    expect(calls).toContainEqual(expect.objectContaining({ body: { stage: "new", index: 0 } }));
  });

  it("sends nothing when a card is dropped where it was, or outside every column", async () => {
    const calls = await openBoard();
    await drop(dragEvent(1, { stage: "new", dealId: 1 }, { clientY: 110 }));
    await drop(dragEvent(1, null));
    await drop(dragEvent(99, { stage: "qualified" }));
    expect(calls.filter((c) => c.method === "POST")).toEqual([]);
    expect(cardNames("New")).toEqual(["Alpha", "Bravo"]);
  });

  it("puts the card back and says why when the server refuses the move", async () => {
    let loads = 0;
    mockApi({
      // Only the first load answers, so the card can only be back because the move was undone.
      "GET /api/deals": () => (++loads === 1 ? deals : new Promise(() => {})),
      "POST /api/deals/1/move": respond(409, { detail: "The deal has changed" }),
    });
    renderScreen(<PipelinePage />);
    await screen.findByRole("link", { name: "Alpha" });
    await drop(dragEvent(1, { stage: "proposal" }));
    expect(await screen.findByText("Couldn't move the deal: The deal has changed")).toBeInTheDocument();
    await waitFor(() => expect(cardNames("New")).toEqual(["Alpha", "Bravo"]));
    expect(cardNames("Proposal")).toEqual([]);
  });

  it("leaves a card where a later move put it when an earlier move fails, reloading once at the end", async () => {
    const answers: ((reply: unknown) => void)[] = [];
    const calls = await openBoard({
      "POST /api/deals/1/move": () => new Promise((resolve) => answers.push(resolve)),
    });
    const loads = () => calls.filter((c) => c.path === "/api/deals").length;
    const before = loads();
    await drop(dragEvent(1, { stage: "qualified" }));
    await drop(dragEvent(1, { stage: "proposal" }));
    await waitFor(() => expect(cardNames("Proposal")).toEqual(["Alpha"]));
    await waitFor(() => expect(answers).toHaveLength(1));
    answers[0](respond(409, { detail: "The deal has changed" }));
    expect(await screen.findByText("Couldn't move the deal: The deal has changed")).toBeInTheDocument();
    expect(cardNames("Proposal")).toEqual(["Alpha"]);
    await waitFor(() => expect(answers).toHaveLength(2));
    expect(loads()).toBe(before);
    answers[1](deal(1, "Alpha", "proposal"));
    await waitFor(() => expect(loads()).toBe(before + 1));
  });

  it("asks to try again when the move doesn't reach the server", async () => {
    await openBoard({
      "POST /api/deals/1/move": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    await drop(dragEvent(1, { stage: "proposal" }));
    expect(await screen.findByText("Couldn't move the deal. Try again.")).toBeInTheDocument();
    await waitFor(() => expect(cardNames("New")).toEqual(["Alpha", "Bravo"]));
  });

  it("asks why before moving a deal to Lost, and sends the reason", async () => {
    const calls = await openBoard({ "POST /api/deals/1/move": deal(1, "Alpha", "lost") });
    await drop(dragEvent(1, { stage: "lost" }));
    const dialog = await screen.findByRole("dialog", { name: "Mark as lost" });
    expect(calls.filter((c) => c.method === "POST")).toEqual([]);
    await userEvent.type(within(dialog).getByLabelText(/Why was it lost/), "  Too expensive ");
    await userEvent.click(within(dialog).getByRole("button", { name: "Mark as lost" }));
    await waitFor(() =>
      expect(calls).toContainEqual(
        expect.objectContaining({ body: { stage: "lost", index: 1, lost_reason: "Too expensive" } }),
      ),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("moves to Lost without a reason when none is given", async () => {
    const calls = await openBoard({ "POST /api/deals/1/move": deal(1, "Alpha", "lost") });
    await drop(dragEvent(1, { stage: "lost", dealId: 5 }, { clientY: 110 }));
    const dialog = await screen.findByRole("dialog", { name: "Mark as lost" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Mark as lost" }));
    await waitFor(() => expect(calls).toContainEqual(expect.objectContaining({ body: { stage: "lost", index: 0 } })));
  });

  it("leaves the card where it was when asking why is cancelled", async () => {
    const calls = await openBoard();
    await drop(dragEvent(1, { stage: "lost" }));
    const dialog = await screen.findByRole("dialog", { name: "Mark as lost" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.filter((c) => c.method === "POST")).toEqual([]);
    expect(cardNames("New")).toEqual(["Alpha", "Bravo"]);
  });

  it("doesn't ask why when a lost deal is reordered among the lost", async () => {
    const calls = await openBoard({ "POST /api/deals/5/move": deal(5, "Echo", "lost") });
    await drop(dragEvent(5, { stage: "lost" }));
    // Dropped on the empty end of its own column: the same place, so nothing to send.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls.filter((c) => c.method === "POST")).toEqual([]);
  });

  it("shows where the card would land while it is dragged, and clears it on drop", async () => {
    await openBoard();
    await moveOver(dragEvent(1, { stage: "qualified", dealId: 3 }, { clientY: 110 }));
    const marker = column("Qualified").querySelector(`.${styles.landing}`);
    expect(marker?.nextElementSibling).toHaveAttribute("data-deal-id", "3");
    expect(column("Qualified")).toHaveClass(styles.hot);
    expect(column("Qualified").getAttribute("style")).toContain("--tint-marigold");

    await moveOver(dragEvent(1, { stage: "qualified", dealId: 3 }, { clientY: 110 }));
    expect(column("Qualified").querySelectorAll(`.${styles.landing}`)).toHaveLength(1);

    await moveOver(dragEvent(1, { stage: "proposal" }));
    expect(column("Qualified")).not.toHaveClass(styles.hot);
    expect(column("Proposal").querySelector(`.${styles.landingEnd}`)).toBeInTheDocument();
    expect(within(column("Proposal")).queryByText("No deals")).not.toBeInTheDocument();

    await drop(dragEvent(1, null));
    expect(column("Proposal")).not.toHaveClass(styles.hot);
  });

  it("marks the column but shows no landing line when the card would stay where it is", async () => {
    await openBoard();
    await moveOver(dragEvent(1, { stage: "new", dealId: 1 }, { clientY: 110 }));
    expect(column("New")).toHaveClass(styles.hot);
    expect(column("New").querySelector(`.${styles.landing}`)).not.toBeInTheDocument();
    await moveOver(dragEvent(1, null));
    expect(column("New")).not.toHaveClass(styles.hot);
  });

  it("lifts a card with the keyboard, showing a copy of it, until Escape puts it back", async () => {
    await openBoard();
    const card = within(column("New")).getByRole("link", { name: "Bravo" }).closest<HTMLElement>("[data-deal-id]")!;
    act(() => card.focus());
    await userEvent.keyboard(" ");
    await waitFor(() => expect(screen.getAllByRole("link", { name: "Bravo" })).toHaveLength(2));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.getAllByRole("link", { name: "Bravo" })).toHaveLength(1));
    expect(cardNames("New")).toEqual(["Alpha", "Bravo"]);
  });

  it("stops a reload in flight when a drag starts, so it can't undo the move", async () => {
    let loads = 0;
    mockApi({ "GET /api/deals": () => (++loads === 1 ? deals : new Promise(() => {})) });
    renderScreen(<PipelinePage />);
    await screen.findByRole("link", { name: "Alpha" });
    void queryClient.refetchQueries({ queryKey: ["deals"] });
    await waitFor(() => expect(queryClient.getQueryState(["deals"])?.fetchStatus).toBe("fetching"));
    await start(1);
    await waitFor(() => expect(queryClient.getQueryState(["deals"])?.fetchStatus).toBe("idle"));
    expect(cardNames("New")).toEqual(["Alpha", "Bravo"]);
  });

  it("announces each step of a move for screen readers", async () => {
    await openBoard();
    const say = board().accessibility?.announcements;
    if (!say) throw new Error("No announcements");
    const active = dragEvent(1, null).active;
    const overCard = dragEvent(1, { stage: "qualified", dealId: 3 }).over!;
    const overColumn = dragEvent(1, { stage: "proposal" }).over!;
    expect(say.onDragStart({ active })).toBe(
      "Picked up Alpha. Use the arrow keys to move it, Space to drop it, Escape to cancel.",
    );
    expect(say.onDragOver({ active, over: overCard })).toBe("Alpha is over Qualified, next to Charlie.");
    expect(say.onDragOver({ active, over: overColumn })).toBe("Alpha is over Proposal.");
    expect(say.onDragOver({ active, over: null })).toBe("Alpha is not over a column.");
    expect(say.onDragEnd({ active, over: overColumn })).toBe("Dropped Alpha in Proposal.");
    expect(say.onDragEnd({ active, over: null })).toBe("Alpha was put back.");
    expect(say.onDragCancel({ active, over: null })).toBe("Moving Alpha was cancelled. It is back where it was.");
    expect(say.onDragStart({ active: dragEvent(99, null).active })).toMatch(/^Picked up card\./);
  });
});

describe("where a drag lands", () => {
  type Args = Parameters<NonNullable<DndContextProps["collisionDetection"]>>[0];
  const box = (left: number, top: number, width: number, height: number) => ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  });
  const targets = [
    { id: "col:new", data: { current: { type: "container", stage: "new" } }, rect: box(0, 0, 200, 800) },
    { id: "col:qualified", data: { current: { type: "container", stage: "qualified" } }, rect: box(220, 0, 200, 800) },
    { id: "card:1", data: { current: { type: "card", stage: "new", dealId: 1 } }, rect: box(10, 100, 180, 80) },
    { id: "card:2", data: { current: { type: "card", stage: "new", dealId: 2 } }, rect: box(10, 190, 180, 80) },
    { id: "card:9", data: { current: {} }, rect: box(10, 280, 180, 80) },
    { id: "unmeasured", data: { current: { type: "card", stage: "new", dealId: 3 } }, rect: null },
  ];
  const collide = (pointer: { x: number; y: number } | null, lifted = box(0, 0, 0, 0)) =>
    board().collisionDetection!({
      droppableContainers: targets.map(({ id, data }) => ({ id, data })),
      droppableRects: new Map(targets.filter((t) => t.rect).map((t) => [t.id, t.rect])),
      pointerCoordinates: pointer,
      collisionRect: lifted,
      active: { id: "card:1" },
    } as unknown as Args);

  it("picks the nearest card in the column under the pointer", async () => {
    await openBoard();
    expect(collide({ x: 50, y: 130 })).toEqual([{ id: "card:1" }]);
    expect(collide({ x: 50, y: 250 })).toEqual([{ id: "card:2" }]);
  });

  it("picks the column itself when it has no cards", async () => {
    await openBoard();
    expect(collide({ x: 300, y: 130 })).toEqual([{ id: "col:qualified" }]);
  });

  it("picks nothing outside every column", async () => {
    await openBoard();
    expect(collide({ x: 210, y: 130 })).toEqual([]);
    expect(collide({ x: 50, y: 900 })).toEqual([]);
  });

  it("uses the middle of the lifted card when there is no pointer", async () => {
    await openBoard();
    expect(collide(null, box(10, 200, 180, 80))).toEqual([{ id: "card:2" }]);
  });
});
