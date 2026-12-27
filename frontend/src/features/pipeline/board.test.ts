import type { Deal } from "../deals/api";
import {
  barShare,
  columnsOf,
  dropIndex,
  expectedRevenue,
  moveCard,
  moveTracker,
  openTotals,
  rollbackMove,
  totalsOf,
} from "./board";

const TODAY = "2026-12-26";
let n = 0;
const deal = (stage: Deal["stage"], position: number, extra: Partial<Deal> = {}): Deal => ({
  id: ++n,
  name: `D${n}`,
  organization_id: 1,
  organization_name: "Org",
  contact_id: 1,
  contact_name: "Ann Archer",
  stage,
  value: 10000,
  probability: 25,
  expected_revenue: 2500,
  close_date: "2027-01-15",
  lost_reason: null,
  position,
  late: false,
  ...extra,
});
const ids = (cards: Deal[]) => cards.map((d) => d.id);

describe("columnsOf", () => {
  it("orders each column by position and keeps closed deals for 90 days", () => {
    const a = deal("new", 1);
    const b = deal("new", 0);
    const recent = deal("won", 0, { close_date: "2026-09-27" }); // exactly 90 days ago
    const old = deal("won", 1, { close_date: "2026-09-26" });
    const c = columnsOf([a, b, recent, old], TODAY);
    expect(ids(c.new)).toEqual([b.id, a.id]);
    expect(ids(c.won)).toEqual([recent.id]);
  });
});

describe("totals", () => {
  it("adds count, value and expected revenue", () => {
    expect(totalsOf([deal("new", 0), deal("new", 1, { value: 500, expected_revenue: 50 })])).toEqual({
      count: 2,
      value: 10500,
      expected: 2550,
    });
  });
  it("open totals leave out won and lost", () => {
    const c = columnsOf([deal("new", 0), deal("won", 0, { close_date: TODAY })], TODAY);
    expect(openTotals(c).count).toBe(1);
  });
  it("bars compare with the largest open column", () => {
    const c = columnsOf([deal("new", 0, { value: 20000 }), deal("qualified", 0, { value: 5000 })], TODAY);
    expect(barShare(5000, c)).toBe(0.25);
    expect(barShare(0, columnsOf([], TODAY))).toBe(0);
  });
});

describe("moveCard", () => {
  it("to another open column: usual probability and expected revenue, a stage change, close date kept", () => {
    const a = deal("new", 0);
    const b = deal("qualified", 0);
    const after = moveCard([a, b], a.id, "proposal", 0, TODAY);
    expect(after.find((d) => d.id === a.id)).toMatchObject({
      stage: "proposal",
      probability: 50,
      expected_revenue: 5000,
      close_date: "2027-01-15",
      position: 0,
    });
  });
  it("renumbers both columns", () => {
    const a = deal("new", 0);
    const b = deal("new", 1);
    const t = deal("qualified", 0);
    const after = moveCard([a, b, t], a.id, "qualified", 0, TODAY);
    expect(after.find((d) => d.id === b.id)!.position).toBe(0);
    expect(after.find((d) => d.id === t.id)!.position).toBe(1);
    expect(after.find((d) => d.id === a.id)!.position).toBe(0);
  });
  it("within a column reorders without changing the stage or the figures", () => {
    const [a, b, c] = [deal("new", 0), deal("new", 1), deal("new", 2)];
    const after = moveCard([a, b, c], a.id, "new", 2, TODAY);
    expect(ids(columnsOf(after, TODAY).new)).toEqual([b.id, c.id, a.id]);
    expect(after.find((d) => d.id === a.id)).toMatchObject({ probability: 25, expected_revenue: 2500 });
    const up = moveCard(after, a.id, "new", 0, TODAY);
    expect(ids(columnsOf(up, TODAY).new)).toEqual([a.id, b.id, c.id]);
  });
  it("to Won sets today and 100%; out of Won leaves the date", () => {
    const a = deal("negotiation", 0, { probability: 75, expected_revenue: 7500 });
    const won = moveCard([a], a.id, "won", 0, TODAY);
    expect(won[0]).toMatchObject({
      stage: "won",
      probability: 100,
      expected_revenue: 10000,
      close_date: TODAY,
      late: false,
    });
    const reopened = moveCard(won, a.id, "new", 0, "2026-12-30");
    expect(reopened[0]).toMatchObject({ stage: "new", close_date: TODAY, probability: 10 });
  });
  it("to Lost keeps the reason, and moving out clears it", () => {
    const a = deal("new", 0);
    const lost = moveCard([a], a.id, "lost", 0, TODAY, "Went with a rival");
    expect(lost[0]).toMatchObject({
      stage: "lost",
      lost_reason: "Went with a rival",
      probability: 0,
      expected_revenue: 0,
    });
    expect(moveCard(lost, a.id, "new", 0, TODAY)[0].lost_reason).toBeNull();
    expect(moveCard([deal("new", 0)], n, "lost", 0, TODAY, "")[0].lost_reason).toBeNull();
  });
  it("a deal already past its close date is late once reopened", () => {
    const a = deal("lost", 0, { close_date: "2026-11-01" });
    expect(moveCard([a], a.id, "new", 0, TODAY)[0].close_date).toBe("2026-11-01");
    const w = deal("won", 0, { close_date: "2026-11-01" });
    expect(moveCard([w], w.id, "new", 0, TODAY)[0].late).toBe(true);
  });
  it("in Won, the index counts only the cards on show, and hidden deals stay after them", () => {
    const hidden = deal("won", 0, { close_date: "2026-01-01" });
    const x = deal("won", 1, { close_date: "2026-12-20" });
    const y = deal("won", 2, { close_date: "2026-12-21" });
    const m = deal("new", 0);
    const after = moveCard([hidden, x, y, m], m.id, "won", 1, TODAY);
    expect(ids(columnsOf(after, TODAY).won)).toEqual([x.id, m.id, y.id]);
    expect(after.find((d) => d.id === hidden.id)!.position).toBe(3);
  });
  it("an unknown id changes nothing", () => {
    const a = deal("new", 0);
    expect(moveCard([a], 999, "won", 0, TODAY)).toEqual([a]);
  });
});

describe("dropIndex", () => {
  const cards = [deal("new", 0), deal("new", 1), deal("new", 2)];
  const [a, b, c] = cards;
  it("takes the slot of the card it is dropped on in its own column", () => {
    expect(dropIndex(cards, a.id, c.id, false)).toBe(2);
    expect(dropIndex(cards, c.id, a.id, true)).toBe(0);
    expect(dropIndex(cards, b.id, b.id, false)).toBe(1);
  });
  it("in another column, goes before or after the card", () => {
    const other = deal("qualified", 0);
    const two = [other, deal("qualified", 1)];
    expect(dropIndex(two, a.id, two[0].id, false)).toBe(0);
    expect(dropIndex(two, a.id, two[0].id, true)).toBe(1);
    expect(dropIndex(two, a.id, two[1].id, true)).toBe(2);
  });
  it("on the empty part of a column, goes to the end", () => {
    expect(dropIndex([], a.id, null, false)).toBe(0);
    expect(dropIndex(cards, a.id, null, false)).toBe(2);
  });
});

it("expected revenue rounds half up", () => {
  expect(expectedRevenue(1005, 50)).toBe(503);
  expect(expectedRevenue(10000, 25)).toBe(2500);
});

describe("rollbackMove", () => {
  const byId = (deals: Deal[]) => [...deals].sort((a, b) => a.id - b.id);

  it("restores the old state after a failed move between columns", () => {
    const a = deal("new", 0);
    const b = deal("new", 1, { probability: 40, expected_revenue: 4000 });
    const c = deal("new", 2);
    const q = deal("qualified", 0);
    const before = [a, b, c, q];
    const moved = moveCard(before, b.id, "qualified", 0, TODAY);
    expect(byId(rollbackMove(moved, before, b.id, TODAY))).toEqual(byId(before));
  });

  it("restores a card moved into Lost, with its own probability, close date and no reason", () => {
    const a = deal("negotiation", 0, { probability: 70, expected_revenue: 7000, close_date: "2026-12-01", late: true });
    const before = [a, deal("negotiation", 1)];
    const moved = moveCard(before, a.id, "lost", 0, TODAY, "Price");
    expect(byId(rollbackMove(moved, before, a.id, TODAY))).toEqual(byId(before));
  });

  it("keeps a later move that is still pending", () => {
    const a = deal("new", 0);
    const b = deal("new", 1);
    const p = deal("proposal", 0);
    const start = [a, b, p];
    const afterFirst = moveCard(start, a.id, "proposal", 1, TODAY); // fails
    const afterSecond = moveCard(afterFirst, b.id, "qualified", 0, TODAY); // still pending
    const rolled = rollbackMove(afterSecond, start, a.id, TODAY);
    const c = columnsOf(rolled, TODAY);
    expect(ids(c.new)).toEqual([a.id]);
    expect(ids(c.qualified)).toEqual([b.id]);
    expect(ids(c.proposal)).toEqual([p.id]);
  });

  it("does nothing when the card has gone", () => {
    const a = deal("new", 0);
    expect(rollbackMove([], [a], a.id, TODAY)).toEqual([]);
  });
});

describe("moveTracker", () => {
  it("knows when a card has moved again since a move started", () => {
    const moves = moveTracker();
    const first = moves.start(1);
    const other = moves.start(2);
    expect(moves.isLatest(1, first)).toBe(true); // another card's move doesn't count
    const second = moves.start(1);
    expect(moves.isLatest(1, first)).toBe(false); // so a failed first move leaves card 1 alone
    expect(moves.isLatest(1, second)).toBe(true);
    expect(moves.isLatest(2, other)).toBe(true);
  });
});
