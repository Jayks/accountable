import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
} from "@dnd-kit/core";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { todayISO } from "../../shared/format";
import { OPEN_STAGES, stageLabel, type StageKey } from "../deals/stages";
import type { Deal } from "../deals/api";
import { LostReasonDialog } from "../deals/LostReasonDialog";
import { useBoardMove } from "./api";
import { barShare, columnsOf, dropIndex, totalsOf } from "./board";
import { ClosedColumn } from "./ClosedColumn";
import { Column, type Landing } from "./Column";
import { CardBody } from "./DealCard";
import { boardKeyboard } from "./keyboard";
import styles from "./pipeline.module.css";

type DropData = { type: "card" | "container"; stage: StageKey; dealId?: number };

/**
 * The pointer picks the column under it, then the nearest card in that column. A keyboard drag has
 * no pointer, so the centre of the lifted card stands in for it.
 */
const collide: CollisionDetection = ({ droppableContainers, droppableRects, pointerCoordinates, collisionRect }) => {
  const p = pointerCoordinates ?? {
    x: collisionRect.left + collisionRect.width / 2,
    y: collisionRect.top + collisionRect.height / 2,
  };
  const zone = droppableContainers.find((c) => {
    const r = droppableRects.get(c.id);
    return (
      (c.data.current as DropData | undefined)?.type === "container" &&
      r &&
      p.x >= r.left &&
      p.x <= r.right &&
      p.y >= r.top &&
      p.y <= r.bottom
    );
  });
  if (!zone) return [];
  const stage = (zone.data.current as DropData).stage;
  const cards = droppableContainers.filter((c) => {
    const d = c.data.current as DropData | undefined;
    return d?.type === "card" && d.stage === stage && droppableRects.get(c.id);
  });
  if (cards.length === 0) return [{ id: zone.id }];
  const distance = (id: string | number) => {
    const r = droppableRects.get(id)!;
    return Math.abs(p.y - (r.top + r.height / 2));
  };
  const nearest = cards.reduce((a, b) => (distance(b.id) < distance(a.id) ? b : a));
  return [{ id: nearest.id }];
};

const dealIdOf = (id: string | number) => Number(String(id).replace("card:", ""));

function pointerY(e: DragMoveEvent | DragEndEvent): number {
  const origin = e.activatorEvent as { clientY?: number };
  if (typeof origin.clientY === "number") return origin.clientY + e.delta.y;
  const box = e.active.rect.current.translated;
  return box ? box.top + box.height / 2 : 0;
}

export function PipelineBoard({ deals, onAdd }: { deals: Deal[]; onAdd: (stage: StageKey) => void }) {
  const queryClient = useQueryClient();
  const move = useBoardMove();
  const today = todayISO();
  const columns = useMemo(() => columnsOf(deals, today), [deals, today]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [landing, setLanding] = useState<Landing>(null);
  const [lostPending, setLostPending] = useState<{ id: number; index: number } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: boardKeyboard }),
  );

  /** Where a drag would land now: a stage and an index among the cards on show there. */
  function targetOf(e: DragMoveEvent | DragEndEvent) {
    if (!e.over) return null;
    const data = e.over.data.current as DropData;
    const id = dealIdOf(e.active.id);
    const cards = columns[data.stage];
    const below = data.type === "card" && pointerY(e) > e.over.rect.top + e.over.rect.height / 2;
    const index = dropIndex(cards, id, data.type === "card" ? (data.dealId ?? null) : null, below);
    const from = columns[deals.find((d) => d.id === id)?.stage ?? data.stage].findIndex((d) => d.id === id);
    const sameStage = deals.find((d) => d.id === id)?.stage === data.stage;
    const without = cards.filter((d) => d.id !== id);
    return { stage: data.stage, index, noop: sameStage && index === from, beforeId: without[index]?.id ?? null };
  }

  function onDragMove(e: DragMoveEvent) {
    const t = targetOf(e);
    setLanding((old) => {
      const next: Landing = t && { stage: t.stage, beforeId: t.beforeId, noop: t.noop };
      return old?.stage === next?.stage && old?.beforeId === next?.beforeId && old?.noop === next?.noop ? old : next;
    });
  }

  function onDragEnd(e: DragEndEvent) {
    const t = targetOf(e);
    setActiveId(null);
    setLanding(null);
    if (!t || t.noop) return;
    const id = dealIdOf(e.active.id);
    const card = deals.find((d) => d.id === id);
    if (!card) return;
    if (t.stage === "lost" && card.stage !== "lost") {
      setLostPending({ id, index: t.index }); // ask why first; Cancel leaves the card where it was (concern 9)
      return;
    }
    move.mutate({ id, stage: t.stage, index: t.index });
  }

  const nameOf = (id: string | number) => deals.find((d) => d.id === dealIdOf(id))?.name ?? "card";
  const place = (over: { id: string | number; data: { current?: unknown } }) => {
    const d = over.data.current as DropData;
    return d.type === "card" ? `${stageLabel(d.stage)}, next to ${nameOf(over.id)}` : stageLabel(d.stage);
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${nameOf(active.id)}. Use the arrow keys to move it, Space to drop it, Escape to cancel.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active.id)} is over ${place(over)}.` : `${nameOf(active.id)} is not over a column.`,
    onDragEnd: ({ active, over }) =>
      over ? `Dropped ${nameOf(active.id)} in ${place(over)}.` : `${nameOf(active.id)} was put back.`,
    onDragCancel: ({ active }) => `Moving ${nameOf(active.id)} was cancelled. It is back where it was.`,
  };

  const active = deals.find((d) => d.id === activeId);
  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={collide}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              "To move a deal, press Space or Enter, then the arrow keys, then Space or Enter again to drop it. Escape cancels.",
          },
        }}
        onDragStart={(e) => {
          setActiveId(dealIdOf(e.active.id));
          void queryClient.cancelQueries({ queryKey: ["deals"] }); // a slow refetch must not undo this move
        }}
        onDragMove={onDragMove}
        onDragOver={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActiveId(null);
          setLanding(null);
        }}
      >
        <div className={styles.board}>
          {OPEN_STAGES.map((s) => (
            <Column
              key={s.key}
              stage={s.key}
              cards={columns[s.key]}
              share={barShare(totalsOf(columns[s.key]).value, columns)}
              landing={landing}
              onAdd={() => onAdd(s.key)}
            />
          ))}
          <ClosedColumn won={columns.won} lost={columns.lost} landing={landing} />
        </div>
        <DragOverlay dropAnimation={null}>
          {active && (
            <div className={`${styles.card} ${styles.lifted}`}>
              <CardBody deal={active} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
      <LostReasonDialog
        open={lostPending !== null}
        onCancel={() => setLostPending(null)}
        onConfirm={(reason) => {
          if (lostPending)
            move.mutate({
              id: lostPending.id,
              stage: "lost",
              index: lostPending.index,
              lost_reason: reason || undefined,
            });
          setLostPending(null);
        }}
      />
    </>
  );
}
