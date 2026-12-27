import type { ReactNode } from "react";

import { Panel } from "./PageTitle";
import styles from "./record.module.css";

export function RecordHeader({
  title,
  badges,
  facts,
  actions,
}: {
  title: string;
  badges?: ReactNode;
  facts?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className={styles.header}>
      <div className={styles.top}>
        <h1 className={styles.title}>{title}</h1>
        {badges}
        <div className={styles.actions}>{actions}</div>
      </div>
      {facts && <dl className={styles.facts}>{facts}</dl>}
    </header>
  );
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.fact}>
      <dt className={styles.factLabel}>{label}</dt>
      <dd style={{ margin: 0 }} className={styles.factValue}>
        {children}
      </dd>
    </div>
  );
}

export function RecordColumns({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div className={styles.columns}>
      <div className={styles.stack}>{left}</div>
      <div>{right}</div>
    </div>
  );
}

export function DetailPanel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Panel>
      <div className={styles.panelHead}>
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </Panel>
  );
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.detailRow}>
      <span className="muted">{label}</span>
      <span style={{ overflowWrap: "anywhere" }}>{children}</span>
    </div>
  );
}

export const recordStyles = styles;
