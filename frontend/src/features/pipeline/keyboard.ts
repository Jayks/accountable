import type { KeyboardCoordinateGetter } from "@dnd-kit/core";

/**
 * Arrow keys on a picked-up card (C22). Up and Down step through the slots of the column it is
 * over; Left and Right jump to the nearest card in the next column or section. Each step puts the
 * card's centre on the target, which the collision rule in Board.tsx reads as "over that card".
 * The 25% and 75% heights mean "before" and "after" a card, which matters in another column.
 */
export const boardKeyboard: KeyboardCoordinateGetter = (event, { context: { active, collisionRect, droppableRects, droppableContainers } }) => {
  if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.code)) return undefined;
  event.preventDefault();
  if (!active || !collisionRect) return undefined;

  const cx = collisionRect.left + collisionRect.width / 2;
  const cy = collisionRect.top + collisionRect.height / 2;
  const at = (x: number, y: number) => ({ x: x - collisionRect.width / 2, y: y - collisionRect.height / 2 });

  const all = droppableContainers.getEnabled().flatMap((c) => {
    const rect = droppableRects.get(c.id);
    return rect ? [{ id: c.id, rect, data: c.data.current as { type: string; stage: string } }] : [];
  });
  const containers = all.filter((d) => d.data.type === "container");
  const cards = all.filter((d) => d.data.type === "card");
  const inColumn = (rect: { left: number; right: number }) => cx >= rect.left && cx <= rect.right;
  const point = (rect: { top: number; height: number }, share: number) => rect.top + rect.height * share;

  if (event.code === "ArrowDown" || event.code === "ArrowUp") {
    const column = cards.filter((d) => inColumn(d.rect)).sort((a, b) => a.rect.top - b.rect.top);
    const current = column.find((d) => cy >= d.rect.top && cy <= d.rect.bottom);
    const x = cx;
    if (event.code === "ArrowDown") {
      if (current && current === column.at(-1) && cy <= point(current.rect, 0.5)) return at(x, point(current.rect, 0.75));
      const next = column.find((d) => d.rect.top + d.rect.height / 2 > cy + 1 && d !== current);
      return next ? at(x, point(next.rect, 0.25)) : undefined;
    }
    if (current && cy > point(current.rect, 0.5)) return at(x, point(current.rect, 0.25));
    const before = [...column].reverse().find((d) => d.rect.top + d.rect.height / 2 < cy - 1 && d !== current);
    return before ? at(x, point(before.rect, 0.25)) : undefined;
  }

  const right = event.code === "ArrowRight";
  const beyond = containers.filter((d) => (right ? d.rect.left > cx : d.rect.right < cx));
  if (beyond.length === 0) return undefined;
  const gap = (d: (typeof beyond)[number]) => (right ? d.rect.left - cx : cx - d.rect.right);
  const nearest = Math.min(...beyond.map(gap));
  const sameColumn = beyond.filter((d) => gap(d) - nearest < 40);
  const vertical = (d: (typeof beyond)[number]) => (cy < d.rect.top ? d.rect.top - cy : cy > d.rect.bottom ? cy - d.rect.bottom : 0);
  const target = [...sameColumn].sort((a, b) => vertical(a) - vertical(b))[0];
  const x = target.rect.left + target.rect.width / 2;
  const inside = cards.filter((d) => d.data.stage === target.data.stage);
  if (inside.length === 0) return at(x, target.rect.top + target.rect.height / 2);
  const closest = [...inside].sort((a, b) => Math.abs(a.rect.top + a.rect.height / 2 - cy) - Math.abs(b.rect.top + b.rect.height / 2 - cy))[0];
  const last = [...inside].sort((a, b) => a.rect.top - b.rect.top).at(-1)!;
  if (cy > last.rect.bottom) return at(x, point(last.rect, 0.75));
  return at(x, point(closest.rect, 0.25));
};
