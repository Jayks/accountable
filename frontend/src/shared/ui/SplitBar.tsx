import styles from "./ui.module.css";

export type Segment = { value: number; color: string; label?: string };

/** A thin bar split into proportional segments. */
export function SplitBar({ segments, height = 8, label }: { segments: Segment[]; height?: number; label?: string }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  return (
    <div className={styles.splitBar} style={{ height }} role="img" aria-label={label}>
      {total > 0 &&
        segments
          .filter((s) => s.value > 0)
          .map((s, i) => (
            <span key={i} title={s.label} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} />
          ))}
    </div>
  );
}
