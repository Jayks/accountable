import { compactMoney, plural } from "../../shared/format";
import { SplitBar } from "../../shared/ui/SplitBar";
import { BY_KEY } from "../deals/stages";
import type { Dashboard } from "./api";
import { Sparkline } from "./charts/Sparkline";
import styles from "./dashboard.module.css";
import { monthChange, tileChange } from "./headline";

export function HeadlineTiles({ data }: { data: Dashboard }) {
  const { open, won_this_month: won } = data;
  const share = open.value > 0 ? Math.round((open.expected / open.value) * 100) : 0;
  const change = monthChange(won.value, won.last_month_value);
  const closed = data.won_12 + data.lost_12;
  return (
    <div className={styles.tiles}>
      <section className={styles.tile} aria-label="Open pipeline">
        <h2>Open pipeline</h2>
        <div className={`mono ${styles.figure}`}>{compactMoney(open.value)}</div>
        <SplitBar
          label="Open value by stage"
          segments={open.by_stage.map((s) => ({
            value: s.value,
            color: BY_KEY[s.stage].color,
            label: `${BY_KEY[s.stage].label}: ${compactMoney(s.value)}`,
          }))}
        />
        <p className={styles.detail}>
          {plural(open.count, "open deal")}
          {open.late_count > 0 && (
            <>
              {" · "}
              <span className={styles.late}>{open.late_count} late</span>
            </>
          )}
        </p>
      </section>
      <section className={styles.tile} aria-label="Expected revenue">
        <h2>Expected revenue</h2>
        <div className={`mono ${styles.figure}`}>{compactMoney(open.expected)}</div>
        <SplitBar
          label={`Expected revenue is ${share}% of open value`}
          segments={[
            { value: share, color: "#06D6A0" },
            { value: 100 - share, color: "#E3EAEC" },
          ]}
        />
        <p className={styles.detail}>{share}% of open value</p>
      </section>
      <section className={styles.tile} aria-label="Won this month">
        <h2>Won this month</h2>
        <div className={`mono ${styles.figure}`}>{compactMoney(won.value)}</div>
        <Sparkline values={data.months.map((m) => m.won_value)} />
        <p className={styles.detail}>
          {plural(won.count, "deal")}
          {change !== null && (
            <>
              {" · "}
              <span className={{ up: styles.up, down: styles.late, level: undefined }[tileChange(change).trend]}>
                {tileChange(change).text}
              </span>
            </>
          )}
        </p>
      </section>
      <section className={styles.tile} aria-label="Win rate">
        <h2>Win rate</h2>
        {data.win_rate === null ? (
          <div className={styles.figureText}>No closed deals yet</div>
        ) : (
          <>
            <div className={`mono ${styles.figure}`}>{Math.round(data.win_rate * 100)}%</div>
            <SplitBar
              label={`${data.won_12} won, ${data.lost_12} lost`}
              segments={[
                { value: data.won_12, color: BY_KEY.won.color, label: "Won" },
                { value: data.lost_12, color: BY_KEY.lost.color, label: "Lost" },
              ]}
            />
            <p className={styles.detail}>
              {data.won_12} won, {data.lost_12} lost in 12 months ({closed} closed)
            </p>
          </>
        )}
      </section>
    </div>
  );
}
