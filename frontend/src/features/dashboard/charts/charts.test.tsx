import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";

import type { Dashboard, Month } from "../api";
import { ChartTooltip } from "./ChartTooltip";
import { Funnel } from "./Funnel";
import { RevenueLine } from "./RevenueLine";
import { Sparkline } from "./Sparkline";
import { WonLostBars } from "./WonLostBars";

// jsdom does no layout, so ResponsiveContainer measures 0 and Recharts draws nothing.
// Here it hands the chart a fixed size instead.
vi.mock("recharts", async (importOriginal) => {
  const recharts = await importOriginal<typeof import("recharts")>();
  return {
    ...recharts,
    ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) =>
      cloneElement(children, { width: 800, height: 300 }),
  };
});

const months: Month[] = [
  { month: "2025-12", won_count: 1, won_value: 12000, lost_count: 0 },
  { month: "2026-01", won_count: 2, won_value: 30000, lost_count: 1 },
  { month: "2026-02", won_count: 0, won_value: 0, lost_count: 2 },
  { month: "2026-03", won_count: 3, won_value: 48500, lost_count: 1 },
];

/** Moves the mouse over the chart's plot area, so Recharts shows its tooltip for the month there. */
function hoverChart(container: HTMLElement, x: number) {
  const wrapper = container.querySelector(".recharts-wrapper");
  if (!wrapper) throw new Error("The chart didn't render");
  fireEvent.mouseMove(wrapper, { clientX: x, clientY: 150 });
}

describe("ChartTooltip", () => {
  it("shows the title and a row per figure, with a swatch only where a row has a color", () => {
    const { container } = render(
      <ChartTooltip
        title="March 2026"
        rows={[
          { label: "Revenue won", value: "$48,500", color: "#06D6A0" },
          { label: "Deals won", value: 3 },
        ]}
      />,
    );
    expect(screen.getByText("March 2026")).toBeInTheDocument();
    expect(screen.getByText("Revenue won")).toBeInTheDocument();
    expect(screen.getByText("$48,500")).toBeInTheDocument();
    expect(screen.getByText("Deals won")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(container.querySelectorAll("span[style]")).toHaveLength(1);
  });
});

describe("Funnel", () => {
  const funnel: Dashboard["funnel"] = [
    { stage: "new", count: 10, value: 200000 },
    { stage: "qualified", count: 6, value: 120000 },
    { stage: "proposal", count: 4, value: 80000 },
    { stage: "negotiation", count: 2, value: 40000 },
    { stage: "won", count: 1, value: 15000 },
  ];

  it("shows each stage with its value and deal count", () => {
    render(<Funnel funnel={funnel} />);
    expect(screen.getByRole("img", { name: /Pipeline by stage/ })).toBeInTheDocument();
    expect(screen.getByText("Negotiation")).toBeInTheDocument();
    expect(screen.getByText("$200K")).toBeInTheDocument();
    expect(screen.getByText("10 deals")).toBeInTheDocument();
    expect(screen.getByText("1 deal")).toBeInTheDocument();
  });

  it("shows the value reaching a stage on hover, and hides it when the mouse leaves", () => {
    const { container } = render(<Funnel funnel={funnel} />);
    const qualified = container.querySelector('[data-stage="qualified"]')!;
    fireEvent.mouseEnter(qualified);
    expect(screen.getByText("Value reaching this stage")).toBeInTheDocument();
    expect(screen.getByText("$120,000")).toBeInTheDocument();
    fireEvent.mouseLeave(qualified);
    expect(screen.queryByText("Value reaching this stage")).not.toBeInTheDocument();
  });

  it("calls the Won figure the value won", () => {
    const { container } = render(<Funnel funnel={funnel} />);
    fireEvent.mouseEnter(container.querySelector('[data-stage="won"]')!);
    expect(screen.getByText("Value won")).toBeInTheDocument();
    expect(screen.getByText("$15,000")).toBeInTheDocument();
  });

  it("still draws every stage when nothing has any value", () => {
    const empty = funnel.map((f) => ({ ...f, count: 0, value: 0 }));
    const { container } = render(<Funnel funnel={empty} />);
    expect(container.querySelectorAll("polygon")).toHaveLength(5);
    expect(screen.getAllByText("$0")).toHaveLength(5);
  });
});

describe("RevenueLine", () => {
  it("lists every month's revenue in a table for screen readers", () => {
    render(<RevenueLine months={months} />);
    const table = screen.getByRole("table", { name: "Revenue won per month" });
    expect(table).toHaveTextContent("December 2025");
    expect(table).toHaveTextContent("March 2026$48,500");
  });

  it("draws the months on the axis, with the year under January only", () => {
    const { container } = render(<RevenueLine months={months} />);
    const ticks = [...container.querySelectorAll(".recharts-xAxis-tick-labels tspan")].map((t) => t.textContent);
    expect(ticks).toEqual(["Dec", "Jan", "2026", "Feb", "Mar"]);
  });

  it("draws the current month's point hollow and labels its value", () => {
    const { container } = render(<RevenueLine months={months} />);
    const dots = [...container.querySelectorAll("circle")];
    expect(dots).toHaveLength(4);
    expect(dots.at(-1)).toHaveAttribute("fill", "#fff");
    expect(dots[0]).toHaveAttribute("fill", "#06D6A0");
    expect(screen.getByText("$48.5K", { selector: "text" })).toBeInTheDocument();
  });

  it("shows a month's revenue and deals on hover, marking the current month as so far", async () => {
    const { container } = render(<RevenueLine months={months} />);
    hoverChart(container, 700);
    expect(await screen.findByText("March 2026 (so far)")).toBeInTheDocument();
    expect(screen.getByText("Deals won")).toBeInTheDocument();
    hoverChart(container, 100);
    expect(await screen.findByText("December 2025", { selector: "div" })).toBeInTheDocument();
  });
});

describe("WonLostBars", () => {
  it("lists every month's won and lost deals in a table for screen readers", () => {
    render(<WonLostBars months={months} />);
    const table = screen.getByRole("table", { name: "Deals won and lost per month" });
    expect(table).toHaveTextContent("January 202621");
    expect(table).toHaveTextContent("February 202602");
  });

  it("labels the axis with month letters and has a legend", () => {
    const { container } = render(<WonLostBars months={months} />);
    const ticks = [
      ...container.querySelectorAll(".recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value"),
    ].map((t) => t.textContent);
    expect(ticks).toEqual(["D", "J", "F", "M"]);
    const legend = container.querySelector(".recharts-legend-wrapper");
    expect(legend).toHaveTextContent("Won");
    expect(legend).toHaveTextContent("Lost");
  });

  it("shows a month's won and lost counts on hover", async () => {
    const { container } = render(<WonLostBars months={months} />);
    hoverChart(container, 300);
    await waitFor(() =>
      expect(container.querySelector(".recharts-tooltip-wrapper")).toHaveTextContent("January 2026Won2Lost1"),
    );
  });
});

describe("Sparkline", () => {
  it("draws a line through the values, hidden from screen readers", () => {
    const { container } = render(<Sparkline values={[1, 4, 2, 8]} />);
    expect(container.firstChild).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector(".recharts-line-curve")).toBeInTheDocument();
  });
});
