import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { Month } from "../api";
import { ChartTooltip } from "./ChartTooltip";
import { monthLetter, points, type Point } from "./months";

const WON = "#073B4C"; // Midnight
const LOST = "#9AAEB4"; // Slate (concern 14)
const INK = "#4F6D78";

/** Deals won and lost per month, side by side (R10.3). */
export function WonLostBars({ months }: { months: Month[] }) {
  const data = points(months);
  return (
    <div style={{ height: 260 }} role="img" aria-label="Deals won and lost per month over the last 12 months.">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -20 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="#E3EAEC" />
          <XAxis
            dataKey="month"
            axisLine={false}
            tickLine={false}
            tick={{ fill: INK, fontSize: 12 }}
            tickFormatter={monthLetter}
          />
          <YAxis axisLine={false} tickLine={false} allowDecimals={false} tick={{ fill: INK, fontSize: 12 }} />
          <Legend
            verticalAlign="top"
            align="right"
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, color: INK, paddingBottom: 8 }}
          />
          <Tooltip
            cursor={{ fill: "rgba(7,59,76,0.05)" }}
            content={({ payload }) => {
              const p = payload?.[0]?.payload as Point | undefined;
              if (!p) return null;
              return (
                <ChartTooltip
                  title={p.long}
                  rows={[
                    { label: "Won", value: p.won_count, color: WON },
                    { label: "Lost", value: p.lost_count, color: LOST },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="won_count" name="Won" fill={WON} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="lost_count" name="Lost" fill={LOST} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
      <table className="sr-only">
        <caption>Deals won and lost per month</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Won</th>
            <th>Lost</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.month}>
              <td>{d.long}</td>
              <td>{d.won_count}</td>
              <td>{d.lost_count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
