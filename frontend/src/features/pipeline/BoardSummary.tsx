import { money } from "../../shared/format";
import type { Totals } from "./board";
import styles from "./pipeline.module.css";

/** Open deals: count, total value and expected revenue (R7.6). */
export function BoardSummary({ totals }: { totals: Totals }) {
  return (
    <div className={styles.chips} aria-label="Open deals">
      <span className={styles.chip}>
        <small>Open deals</small>
        <b className="mono">{totals.count}</b>
      </span>
      <span className={styles.chip}>
        <small>Open value</small>
        <b className="mono">{money(totals.value)}</b>
      </span>
      <span className={styles.chip}>
        <small>Expected revenue</small>
        <b className="mono">{money(totals.expected)}</b>
      </span>
    </div>
  );
}
