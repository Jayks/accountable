import type { ReactNode } from "react";

import styles from "../dashboard.module.css";

/** The tooltip body every chart shares: a title, then label and figure rows (R10.8). */
export function ChartTooltip({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; value: ReactNode; color?: string }[];
}) {
  return (
    <div className={styles.tooltip}>
      <div className={styles.tooltipTitle}>{title}</div>
      {rows.map((r) => (
        <div key={r.label} className={styles.tooltipRow}>
          {r.color && <span className={styles.swatch} style={{ background: r.color }} />}
          <span>{r.label}</span>
          <b className="mono">{r.value}</b>
        </div>
      ))}
    </div>
  );
}
