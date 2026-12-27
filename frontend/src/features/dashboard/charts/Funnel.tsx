import { useState } from "react";

import { compactMoney, money, plural } from "../../../shared/format";
import { BY_KEY } from "../../deals/stages";
import type { Dashboard } from "../api";
import styles from "../dashboard.module.css";
import { ChartTooltip } from "./ChartTooltip";

const W = 220;
const H = 40;
// White text only where it passes 4.5:1; Negotiation uses its darker text shade (spec: Funnel).
const FILL: Record<string, { fill: string; text: string }> = {
  new: { fill: "#06D6A0", text: "#073B4C" },
  qualified: { fill: "#FFC145", text: "#073B4C" },
  proposal: { fill: "#F78C6B", text: "#073B4C" },
  negotiation: { fill: "#0E7699", text: "#FFFFFF" },
  won: { fill: "#073B4C", text: "#FFFFFF" },
};

/** One segment per stage, narrowing from its value to the next stage's (R10.4, concern 7). */
export function Funnel({ funnel }: { funnel: Dashboard["funnel"] }) {
  const max = Math.max(1, ...funnel.map((f) => f.value));
  const [hover, setHover] = useState<number | null>(null);
  const width = (v: number) => Math.max(0.1, v / max) * W;
  return (
    <div className={styles.funnel} role="img" aria-label="Pipeline by stage: the value that reaches each stage.">
      {funnel.map((f, i) => {
        const top = width(f.value);
        const bottom = i < funnel.length - 1 ? width(funnel[i + 1].value) : top * 0.8;
        const c = (W - top) / 2;
        const d = (W - bottom) / 2;
        const colors = FILL[f.stage];
        return (
          <div
            key={f.stage}
            className={styles.funnelRow}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            data-stage={f.stage}
          >
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" aria-hidden="true">
              <polygon points={`${c},0 ${W - c},0 ${W - d},${H - 2} ${d},${H - 2}`} fill={colors.fill} />
            </svg>
            <span className={styles.funnelName} style={{ color: colors.text }}>
              {BY_KEY[f.stage].label}
            </span>
            <span className={styles.funnelFigures}>
              <b className="mono">{compactMoney(f.value)}</b>
              <small>{plural(f.count, "deal")}</small>
            </span>
            {hover === i && (
              <div className={styles.funnelTip}>
                <ChartTooltip
                  title={BY_KEY[f.stage].label}
                  rows={[
                    { label: f.stage === "won" ? "Value won" : "Value reaching this stage", value: money(f.value) },
                    { label: "Deals", value: f.count },
                  ]}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
