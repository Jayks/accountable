// Pure board calculations: what each column shows, its totals, and the optimistic result of a move.
// Mirrors backend/app/crm/{pipeline,stages}.py so the board can update before the server replies.

import { addDaysISO } from "../../shared/format";
import type { Deal } from "../deals/api";
import { BY_KEY, OPEN_STAGES, isOpenStage, type StageKey } from "../deals/stages";

export const CLOSED_VISIBLE_DAYS = 90;

export type Totals = { count: number; value: number; expected: number };

/** The six places a card can sit: four open columns and the Won and Lost sections. */
export type Columns = Record<StageKey, Deal[]>;

const byPosition = (a: Deal, b: Deal) => a.position - b.position || b.id - a.id;

export const expectedRevenue = (value: number, probability: number) => Math.floor((value * probability + 50) / 100);

const emptyColumns = (): Columns => ({ new: [], qualified: [], proposal: [], negotiation: [], won: [], lost: [] });

/** Closed deals show for 90 days after they closed (R7.1). */
export function isShown(deal: Deal, today: string): boolean {
  return isOpenStage(deal.stage) || deal.close_date >= addDaysISO(today, -CLOSED_VISIBLE_DAYS);
}

/** Cards on show in each column, in saved order. */
export function columnsOf(deals: Deal[], today: string): Columns {
  const columns = emptyColumns();
  for (const deal of [...deals].sort(byPosition)) if (isShown(deal, today)) columns[deal.stage].push(deal);
  return columns;
}

export function totalsOf(cards: Deal[]): Totals {
  return cards.reduce(
    (t, d) => ({ count: t.count + 1, value: t.value + d.value, expected: t.expected + d.expected_revenue }),
    { count: 0, value: 0, expected: 0 },
  );
}

export function openTotals(columns: Columns): Totals {
  return totalsOf(OPEN_STAGES.flatMap((s) => columns[s.key]));
}

/** The bar under an open column's header: its value against the largest open column. */
export function barShare(value: number, columns: Columns): number {
  const largest = Math.max(0, ...OPEN_STAGES.map((s) => totalsOf(columns[s.key]).value));
  return largest === 0 ? 0 : value / largest;
}

/**
 * Move a card to `index` among the cards on show in `stage`, as the server will (R7.3–R7.5, R7.8).
 * Returns new deal objects only for what changed. A stage change sets the usual probability, and
 * Won or Lost sets today as the close date; the reason is kept for Lost only.
 */
export function moveCard(
  deals: Deal[],
  id: number,
  stage: StageKey,
  index: number,
  today: string,
  lostReason?: string | null,
): Deal[] {
  const card = deals.find((d) => d.id === id);
  if (!card) return deals;
  const changed = card.stage !== stage;
  const moved: Deal = changed
    ? {
        ...card,
        stage,
        probability: BY_KEY[stage].probability,
        expected_revenue: expectedRevenue(card.value, BY_KEY[stage].probability),
        close_date: isOpenStage(stage) ? card.close_date : today,
        lost_reason: stage === "lost" ? lostReason || null : null,
        late: isOpenStage(stage) && card.close_date < today,
      }
    : card;

  const others = deals.filter((d) => d.id !== id);
  const column = others.filter((d) => d.stage === stage).sort(byPosition);
  const shown = column.filter((d) => isShown(d, today));
  const hidden = column.filter((d) => !isShown(d, today));
  const at = Math.max(0, Math.min(index, shown.length));
  const order = [...shown.slice(0, at), moved, ...shown.slice(at), ...hidden];

  const positions = new Map<number, number>(order.map((d, i) => [d.id, i]));
  if (changed) {
    others
      .filter((d) => d.stage === card.stage)
      .sort(byPosition)
      .forEach((d, i) => positions.set(d.id, i));
  }
  const next = [...others, moved].map((d) =>
    positions.has(d.id) && positions.get(d.id) !== d.position ? { ...d, position: positions.get(d.id)! } : d,
  );
  return next;
}

/**
 * Undo one failed move (R7.3): put card `id` back as it was in `before`, the deals as they stood
 * just before that move, at the same place among the cards on show in its old column. Other cards'
 * moves made since are kept, so a second move still waiting on the server doesn't snap back. Don't
 * call it when the same card has moved again since (see `moveTracker`).
 */
export function rollbackMove(deals: Deal[], before: Deal[], id: number, today: string): Deal[] {
  const original = before.find((d) => d.id === id);
  if (!original || !deals.some((d) => d.id === id)) return deals;
  const oldShown = before.filter((d) => d.stage === original.stage && isShown(d, today)).sort(byPosition);
  const index = Math.max(
    0,
    oldShown.findIndex((d) => d.id === id),
  );
  return moveCard(deals, id, original.stage, index, today).map((d) =>
    d.id === id ? { ...original, position: d.position } : d,
  );
}

/**
 * Remembers each card's latest move, so a failed move only rolls its card back when no later move
 * of that same card is waiting: the later move then decides where it ends up, and the refetch after
 * the last move settles shows the server's answer.
 */
export function moveTracker() {
  let count = 0;
  const latest = new Map<number, number>();
  return {
    /** Call when a move starts; keep the number it returns. */
    start(id: number): number {
      latest.set(id, ++count);
      return count;
    },
    /** True when `move` is still the newest move of card `id`. */
    isLatest(id: number, move: number): boolean {
      return latest.get(id) === move;
    },
  };
}

/**
 * Where a dropped card lands, as an index among the cards on show in the target.
 * `overId` is the card dropped on, or null for the empty part of a column (the end).
 * In its own column it takes the slot of the card it is dropped on, as a sortable list does;
 * in another column it goes before that card, or after it when `below` is true.
 */
export function dropIndex(cards: Deal[], activeId: number, overId: number | null, below: boolean): number {
  const without = cards.filter((d) => d.id !== activeId);
  if (overId === null) return without.length;
  const from = cards.findIndex((d) => d.id === activeId);
  const over = cards.findIndex((d) => d.id === overId);
  if (over < 0) return without.length;
  if (from >= 0) return over; // same column; dropped on itself leaves it where it is
  return Math.min(without.length, over + (below ? 1 : 0));
}
