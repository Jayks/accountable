import type { ReactNode } from "react";

import styles from "./ui.module.css";

export type Tone = "sea" | "marigold" | "coral" | "cerulean" | "raspberry" | "midnight" | "slate" | "neutral";

export function Badge({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span className={`${styles.badge} ${styles[tone]}`} title={title}>
      {children}
    </span>
  );
}
