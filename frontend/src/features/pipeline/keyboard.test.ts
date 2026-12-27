import type { ClientRect, KeyboardCoordinateGetter, UniqueIdentifier } from "@dnd-kit/core";

import { boardKeyboard } from "./keyboard";

// A board laid out in fixed boxes: four open columns 200 wide with a 20 gap, then the Closed column
// split into Won (top) and Lost (below). Cards are 180 by 80, 10 apart, from y = 100.
type Box = { id: string; rect: ClientRect; data: { type: "card" | "container"; stage: string }; disabled?: boolean };

const rect = (left: number, top: number, width: number, height: number): ClientRect => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

const COLUMN_LEFT = { new: 0, qualified: 220, proposal: 440, negotiation: 660, won: 880, lost: 880 } as const;
type Stage = keyof typeof COLUMN_LEFT;

const column = (stage: Stage): Box => ({
  id: `col:${stage}`,
  rect:
    stage === "won"
      ? rect(880, 0, 200, 300)
      : stage === "lost"
        ? rect(880, 310, 200, 500)
        : rect(COLUMN_LEFT[stage], 0, 200, 800),
  data: { type: "container", stage },
});

/** The `n`th card (from 0) in a column; Lost cards start below the Won section. */
const card = (stage: Stage, n: number, id = `card:${stage}${n}`): Box => ({
  id,
  rect: rect(COLUMN_LEFT[stage] + 10, (stage === "lost" ? 410 : 100) + n * 90, 180, 80),
  data: { type: "card", stage },
});

const allColumns = (["new", "qualified", "proposal", "negotiation", "won", "lost"] as const).map(column);

/** The lifted card's box, with its centre at (x, y). */
const liftedAt = (x: number, y: number) => rect(x - 90, y - 40, 180, 80);

/** The centre the getter moves the lifted card to, or undefined when it stays put. */
function press(code: string, lifted: ClientRect | null, boxes: Box[], active: UniqueIdentifier | null = "card:new0") {
  const event = new KeyboardEvent("keydown", { code, cancelable: true });
  const args = {
    active: "card:new0",
    currentCoordinates: { x: 0, y: 0 },
    context: {
      active: active === null ? null : { id: active },
      collisionRect: lifted,
      droppableRects: new Map(boxes.filter((b) => b.rect.width > 0).map((b) => [b.id, b.rect])),
      droppableContainers: {
        getEnabled: () => boxes.filter((b) => !b.disabled).map((b) => ({ id: b.id, data: { current: b.data } })),
      },
    },
  } as unknown as Parameters<KeyboardCoordinateGetter>[1];
  const result = boardKeyboard(event, args) as { x: number; y: number } | undefined;
  return {
    prevented: event.defaultPrevented,
    centre: result && { x: result.x + (lifted?.width ?? 0) / 2, y: result.y + (lifted?.height ?? 0) / 2 },
  };
}

// Card n in a column spans y = 100 + 90n to 180 + 90n: 25% is at 120 + 90n, 50% at 140, 75% at 160.
const quarter = (n: number) => 120 + n * 90;
const threeQuarters = (n: number) => 160 + n * 90;
const NEW_X = 100;
const QUALIFIED_X = 320;

describe("boardKeyboard", () => {
  const newColumn = [card("new", 0), card("new", 1), card("new", 2)];

  it("ignores keys other than the arrows, and lets them through", () => {
    for (const code of ["Space", "Enter", "Escape", "KeyA"]) {
      expect(press(code, liftedAt(NEW_X, 140), [...allColumns, ...newColumn])).toEqual({
        prevented: false,
        centre: undefined,
      });
    }
  });

  it("takes the arrow keys, but moves nothing when no card is lifted or it has no box yet", () => {
    expect(press("ArrowDown", liftedAt(NEW_X, 140), [...allColumns, ...newColumn], null)).toEqual({
      prevented: true,
      centre: undefined,
    });
    expect(press("ArrowDown", null, [...allColumns, ...newColumn])).toEqual({ prevented: true, centre: undefined });
  });

  describe("Down", () => {
    it("moves to just before the next card in the column", () => {
      expect(press("ArrowDown", liftedAt(NEW_X, quarter(0)), [...allColumns, ...newColumn]).centre).toEqual({
        x: NEW_X,
        y: quarter(1),
      });
    });

    it("moves from the gap between cards to the next card below", () => {
      expect(press("ArrowDown", liftedAt(NEW_X, 185), [...allColumns, ...newColumn]).centre).toEqual({
        x: NEW_X,
        y: quarter(1),
      });
    });

    it("moves to after the last card, then no further", () => {
      const boxes = [...allColumns, ...newColumn];
      expect(press("ArrowDown", liftedAt(NEW_X, quarter(2)), boxes).centre).toEqual({ x: NEW_X, y: threeQuarters(2) });
      expect(press("ArrowDown", liftedAt(NEW_X, threeQuarters(2)), boxes).centre).toBeUndefined();
    });

    it("only steps through cards in the column the lifted card is over", () => {
      const boxes = [...allColumns, card("new", 0), card("qualified", 1)];
      expect(press("ArrowDown", liftedAt(NEW_X, quarter(0)), boxes).centre).toEqual({ x: NEW_X, y: threeQuarters(0) });
    });

    it("moves nothing in an empty column", () => {
      expect(press("ArrowDown", liftedAt(NEW_X, 140), allColumns).centre).toBeUndefined();
    });
  });

  describe("Up", () => {
    it("moves from after a card to before it", () => {
      expect(press("ArrowUp", liftedAt(NEW_X, threeQuarters(1)), [...allColumns, ...newColumn]).centre).toEqual({
        x: NEW_X,
        y: quarter(1),
      });
    });

    it("moves from before a card to before the one above", () => {
      expect(press("ArrowUp", liftedAt(NEW_X, quarter(2)), [...allColumns, ...newColumn]).centre).toEqual({
        x: NEW_X,
        y: quarter(1),
      });
    });

    it("moves from below the last card to before it", () => {
      expect(press("ArrowUp", liftedAt(NEW_X, 500), [...allColumns, ...newColumn]).centre).toEqual({
        x: NEW_X,
        y: quarter(2),
      });
    });

    it("moves no further than before the first card", () => {
      expect(press("ArrowUp", liftedAt(NEW_X, quarter(0)), [...allColumns, ...newColumn]).centre).toBeUndefined();
    });
  });

  describe("Left and Right", () => {
    it("moves to the middle of an empty column", () => {
      expect(press("ArrowRight", liftedAt(NEW_X, quarter(0)), [...allColumns, ...newColumn]).centre).toEqual({
        x: QUALIFIED_X,
        y: 400,
      });
    });

    it("moves to before the card in the next column nearest in height", () => {
      const boxes = [...allColumns, ...newColumn, card("qualified", 0), card("qualified", 1), card("qualified", 2)];
      expect(press("ArrowRight", liftedAt(NEW_X, quarter(1) + 5), boxes).centre).toEqual({
        x: QUALIFIED_X,
        y: quarter(1),
      });
    });

    it("moves to after the last card when the lifted card is below every card there", () => {
      const boxes = [...allColumns, ...newColumn, card("qualified", 0)];
      expect(press("ArrowRight", liftedAt(NEW_X, quarter(2)), boxes).centre).toEqual({
        x: QUALIFIED_X,
        y: threeQuarters(0),
      });
    });

    it("moves left to the previous column", () => {
      const boxes = [...allColumns, card("new", 0), card("qualified", 0)];
      expect(press("ArrowLeft", liftedAt(QUALIFIED_X, quarter(0)), boxes).centre).toEqual({ x: NEW_X, y: quarter(0) });
    });

    it("moves nothing past the first or the last column", () => {
      const boxes = [...allColumns, ...newColumn];
      expect(press("ArrowLeft", liftedAt(NEW_X, quarter(0)), boxes)).toEqual({ prevented: true, centre: undefined });
      expect(press("ArrowRight", liftedAt(980, 150), boxes).centre).toBeUndefined();
    });

    it("picks the Won or the Lost section by height in the Closed column", () => {
      const boxes = [...allColumns, card("negotiation", 0), card("won", 0), card("lost", 0)];
      expect(press("ArrowRight", liftedAt(760, quarter(0)), boxes).centre).toEqual({ x: 980, y: quarter(0) });
      expect(press("ArrowRight", liftedAt(760, 450), boxes).centre).toEqual({ x: 980, y: 430 });
    });

    it("skips disabled drop targets and ones not measured yet", () => {
      const boxes = [
        { ...column("qualified"), disabled: true },
        { ...column("proposal"), rect: rect(0, 0, 0, 0) },
        column("new"),
        column("negotiation"),
        card("new", 0),
      ];
      expect(press("ArrowRight", liftedAt(NEW_X, quarter(0)), boxes).centre).toEqual({ x: 760, y: 400 });
    });
  });
});
