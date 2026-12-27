import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { compactMoney, money } from "../../../shared/format";
import type { Month } from "../api";
import { ChartTooltip } from "./ChartTooltip";
import { points, type Point } from "./months";

const COLOR = "#06D6A0"; // Sea Green, the brand's first color (spec: Dashboard)
const INK = "#4F6D78";

/** Revenue won per month for 12 months; the current month is partial, so its point is hollow (R10.2). */
export function RevenueLine({ months }: { months: Month[] }) {
  const data = points(months);
  const last = data.length - 1;
  return (
    <div
      style={{ height: 300 }}
      role="img"
      aria-label="Revenue won per month over the last 12 months. The same figures are in the table below."
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 28, right: 24, bottom: 8, left: 8 }}>
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={COLOR} stopOpacity={0.22} />
              <stop offset="100%" stopColor={COLOR} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#E3EAEC" />
          <XAxis
            dataKey="month"
            axisLine={false}
            tickLine={false}
            interval={0}
            height={40}
            tickMargin={8}
            tick={(props: { x?: number | string; y?: number | string; payload?: { value: string } }) => {
              const key = props.payload?.value ?? "";
              const point = data.find((d) => d.month === key);
              return (
                <text
                  x={props.x}
                  y={props.y}
                  textAnchor="middle"
                  fill={INK}
                  fontSize={12}
                  fontFamily="var(--font-mono)"
                >
                  <tspan x={props.x} dy="0.71em">
                    {point?.label}
                  </tspan>
                  {point?.year && (
                    <tspan x={props.x} dy="1.3em">
                      {point.year}
                    </tspan>
                  )}
                </text>
              );
            }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: INK, fontSize: 12, fontFamily: "var(--font-mono)" }}
            tickFormatter={compactMoney}
            width={56}
          />
          <Tooltip
            cursor={{ stroke: "#9AAEB4", strokeDasharray: "3 3" }}
            content={({ payload }) => {
              const p = payload?.[0]?.payload as Point | undefined;
              if (!p) return null;
              return (
                <ChartTooltip
                  title={p.long + (p.month === data[last].month ? " (so far)" : "")}
                  rows={[
                    { label: "Revenue won", value: money(p.won_value), color: COLOR },
                    { label: "Deals won", value: p.won_count },
                  ]}
                />
              );
            }}
          />
          <Area
            type="linear"
            dataKey="won_value"
            stroke="none"
            fill="url(#revenueFill)"
            isAnimationActive={false}
            activeDot={false}
          />
          <Line
            type="linear"
            dataKey="won_value"
            stroke={COLOR}
            strokeWidth={3}
            isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; index?: number }) => {
              const { cx = 0, cy = 0, index = 0 } = props;
              const partial = index === last;
              return (
                <circle
                  key={index}
                  cx={cx}
                  cy={cy}
                  r={5}
                  fill={partial ? "#fff" : COLOR}
                  stroke={partial ? COLOR : "#fff"}
                  strokeWidth={partial ? 2.5 : 2}
                />
              );
            }}
            activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2 }}
            label={(props: { x?: number | string; y?: number | string; index?: number; value?: unknown }) =>
              props.index === last ? (
                <text
                  key="last"
                  x={props.x}
                  y={Number(props.y ?? 0) - 14}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={600}
                  fill="#073B4C"
                  className="mono"
                >
                  {compactMoney(Number(props.value ?? 0))}
                </text>
              ) : (
                <g key={props.index} />
              )
            }
          />
        </ComposedChart>
      </ResponsiveContainer>
      <table className="sr-only">
        <caption>Revenue won per month</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Revenue won</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.month}>
              <td>{d.long}</td>
              <td>{money(d.won_value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
