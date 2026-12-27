import type { KeyboardCoordinateGetter } from "@dnd-kit/core";

type Rect = { top: number; bottom: number; left: number; right: number; width: number; height: number };
type Target = { rect: Rect; data: { type: string; stage: string } };
/** Where the card's centre is now, and how to turn a target centre into the card's new top-left corner. */
type Position = { cx: number; cy: number; at: (x: number, y: number) => { x: number; y: number } };

const KEYS = ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"];
const point = (rect: { top: number; height: number }, share: number) => rect.top + rect.height * share;
const middle = (rect: { top: number; height: number }) => point(rect, 0.5);

/** Up and Down: the slots of the column the card is over. */
function stepInColumn(down: boolean, cards: Target[], { cx, cy, at }: Position) {
  const column = cards.filter((d) => cx >= d.rect.left && cx <= d.rect.right).sort((a, b) => a.rect.top - b.rect.top);
  const current = column.find((d) => cy >= d.rect.top && cy <= d.rect.bottom);
  if (down) {
    if (current && current === column.at(-1) && cy <= middle(current.rect)) return at(cx, point(current.rect, 0.75));
    const next = column.find((d) => middle(d.rect) > cy + 1 && d !== current);
    return next ? at(cx, point(next.rect, 0.25)) : undefined;
  }
  if (current && cy > middle(current.rect)) return at(cx, point(current.rect, 0.25));
  const before = [...column].reverse().find((d) => middle(d.rect) < cy - 1 && d !== current);
  return before ? at(cx, point(before.rect, 0.25)) : undefined;
}

/** Left and Right: the nearest column or section that way, then the card in it nearest the same height. */
function stepAcross(right: boolean, containers: Target[], cards: Target[], { cx, cy, at }: Position) {
  const beyond = containers.filter((d) => (right ? d.rect.left > cx : d.rect.right < cx));
  if (beyond.length === 0) return undefined;
  const gap = (d: Target) => (right ? d.rect.left - cx : cx - d.rect.right);
  const nearest = Math.min(...beyond.map(gap));
  const sameColumn = beyond.filter((d) => gap(d) - nearest < 40);
  const vertical = (d: Target) => Math.max(d.rect.top - cy, cy - d.rect.bottom, 0);
  const target = [...sameColumn].sort((a, b) => vertical(a) - vertical(b))[0];
  const x = target.rect.left + target.rect.width / 2;
  const inside = cards.filter((d) => d.data.stage === target.data.stage);
  if (inside.length === 0) return at(x, middle(target.rect));
  const closest = [...inside].sort((a, b) => Math.abs(middle(a.rect) - cy) - Math.abs(middle(b.rect) - cy))[0];
  const last = [...inside].sort((a, b) => a.rect.top - b.rect.top).at(-1)!;
  if (cy > last.rect.bottom) return at(x, point(last.rect, 0.75));
  return at(x, point(closest.rect, 0.25));
}

/**
 * Arrow keys on a picked-up card (C22). Up and Down step through the slots of the column it is
 * over; Left and Right jump to the nearest card in the next column or section. Each step puts the
 * card's centre on the target, which the collision rule in Board.tsx reads as "over that card".
 * The 25% and 75% heights mean "before" and "after" a card, which matters in another column.
 */
export const boardKeyboard: KeyboardCoordinateGetter = (
  event,
  { context: { active, collisionRect, droppableRects, droppableContainers } },
) => {
  if (!KEYS.includes(event.code)) return undefined;
  event.preventDefault();
  if (!active || !collisionRect) return undefined;

  const position: Position = {
    cx: collisionRect.left + collisionRect.width / 2,
    cy: collisionRect.top + collisionRect.height / 2,
    at: (x, y) => ({ x: x - collisionRect.width / 2, y: y - collisionRect.height / 2 }),
  };
  const all = droppableContainers.getEnabled().flatMap((c) => {
    const rect = droppableRects.get(c.id);
    return rect ? [{ rect, data: c.data.current as Target["data"] }] : [];
  });
  const cards = all.filter((d) => d.data.type === "card");
  if (event.code === "ArrowDown" || event.code === "ArrowUp")
    return stepInColumn(event.code === "ArrowDown", cards, position);
  const containers = all.filter((d) => d.data.type === "container");
  return stepAcross(event.code === "ArrowRight", containers, cards, position);
};
