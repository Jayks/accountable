import { compactMoney } from "../../shared/format";
import { SplitBar } from "../../shared/ui/SplitBar";
import type { Deal } from "../deals/api";
import { BY_KEY, type StageKey } from "../deals/stages";
import { totalsOf } from "./board";
import { Cards, DropZone, type Landing } from "./Column";
import styles from "./pipeline.module.css";

function Section({ stage, cards, landing }: { stage: "won" | "lost"; cards: Deal[]; landing: Landing }) {
  const info = BY_KEY[stage as StageKey];
  const totals = totalsOf(cards);
  return (
    <DropZone
      stage={stage}
      landing={landing}
      label={info.label}
      className={`${styles.section} ${stage === "lost" ? styles.grow : ""}`}
    >
      <h3 className={styles.sectionHeading}>
        <span className={styles.sectionLabel}>
          <i
            className={styles.sectionDot}
            style={{ background: stage === "won" ? "var(--ink)" : "var(--slate)" }}
            aria-hidden="true"
          />
          {info.label} · {totals.count}
        </span>
        <b className="mono">{compactMoney(totals.value)}</b>
      </h3>
      <Cards stage={stage} cards={cards} landing={landing} empty={`No ${info.label.toLowerCase()} deals`} />
    </DropZone>
  );
}

export function ClosedColumn({ won, lost, landing }: { won: Deal[]; lost: Deal[]; landing: Landing }) {
  const wonValue = totalsOf(won).value;
  const lostValue = totalsOf(lost).value;
  return (
    <section aria-label="Closed" className={`${styles.column} ${styles.closed}`}>
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <h2>Closed · last 90 days</h2>
        </div>
        <div className={styles.figures}>
          <span>
            <small>Won</small>
            <b className="mono">{compactMoney(wonValue)}</b>
          </span>
          <span style={{ textAlign: "right" }}>
            <small>Lost</small>
            <b className="mono">{compactMoney(lostValue)}</b>
          </span>
        </div>
        <SplitBar
          height={4}
          label="Value won against value lost"
          segments={[
            { value: wonValue, color: BY_KEY.won.color, label: "Won" },
            { value: lostValue, color: BY_KEY.lost.color, label: "Lost" },
          ]}
        />
      </header>
      <Section stage="won" cards={won} landing={landing} />
      <Section stage="lost" cards={lost} landing={landing} />
    </section>
  );
}
