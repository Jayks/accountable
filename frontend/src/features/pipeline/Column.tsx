import { useDroppable } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";

import { compactMoney, plural } from "../../shared/format";
import { IconButton } from "../../shared/ui/Button";
import type { Deal } from "../deals/api";
import { BY_KEY, type StageKey } from "../deals/stages";
import { totalsOf } from "./board";
import { DealCard } from "./DealCard";
import styles from "./pipeline.module.css";

/** Where the dragged card would land: the stage and the card it goes before (null: the end). */
export type Landing = { stage: StageKey; beforeId: number | null; noop: boolean } | null;

export function Cards({
  stage,
  cards,
  landing,
  empty,
}: {
  stage: StageKey;
  cards: Deal[];
  landing: Landing;
  empty: string;
}) {
  const here = landing?.stage === stage && !landing.noop ? landing : null;
  return (
    <div className={styles.cards}>
      {cards.map((deal) => (
        <div key={deal.id} className={styles.slot}>
          {here?.beforeId === deal.id && <div className={styles.landing} aria-hidden="true" />}
          <DealCard deal={deal} />
        </div>
      ))}
      {here && here.beforeId === null && <div className={styles.landingEnd} aria-hidden="true" />}
      {cards.length === 0 && !here && <p className={styles.empty}>{empty}</p>}
    </div>
  );
}

/** A drop target: the whole column, so dropping below the last card still counts. */
export function DropZone({
  stage,
  landing,
  className = "",
  label,
  children,
}: {
  stage: StageKey;
  landing: Landing;
  className?: string;
  label: string;
  children: ReactNode;
}) {
  const { setNodeRef } = useDroppable({ id: `col:${stage}`, data: { type: "container", stage } });
  const hot = landing?.stage === stage;
  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      className={`${className} ${hot ? styles.hot : ""}`}
      style={hot ? { background: BY_KEY[stage].tint } : undefined}
    >
      {children}
    </section>
  );
}

type OpenProps = { stage: StageKey; cards: Deal[]; share: number; landing: Landing; onAdd: () => void };

export function Column({ stage, cards, share, landing, onAdd }: OpenProps) {
  const info = BY_KEY[stage];
  const totals = totalsOf(cards);
  return (
    <DropZone stage={stage} landing={landing} label={info.label} className={styles.column}>
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <span className={styles.dot} style={{ background: info.color }} aria-hidden="true" />
          <h2>{info.label}</h2>
          <span className={styles.count} aria-label={plural(totals.count, "deal")}>
            {totals.count}
          </span>
          <IconButton label={`Add deal to ${info.label}`} onClick={onAdd}>
            <Plus size={16} />
          </IconButton>
        </div>
        <div className={styles.figures}>
          <span>
            <small>Value</small>
            <b className="mono">{compactMoney(totals.value)}</b>
          </span>
          <span style={{ textAlign: "right" }}>
            <small>Expected</small>
            <b className="mono">{compactMoney(totals.expected)}</b>
          </span>
        </div>
        <div className={styles.bar} aria-hidden="true">
          <span style={{ width: `${share * 100}%`, background: info.color }} />
        </div>
      </header>
      <Cards stage={stage} cards={cards} landing={landing} empty="No deals" />
    </DropZone>
  );
}
