import { render, screen } from "@testing-library/react";

import { SplitBar } from "./SplitBar";

const segments = (label = "Pipeline by stage") => screen.getByRole("img", { name: label }).querySelectorAll("span");

test("each segment's width is its share of the total, in its own color", () => {
  render(
    <SplitBar
      label="Pipeline by stage"
      segments={[
        { value: 3, color: "red", label: "New" },
        { value: 1, color: "blue", label: "Won" },
      ]}
    />,
  );
  const [first, second] = segments();
  expect(first.style.width).toBe("75%");
  expect(first.style.background).toBe("red");
  expect(first).toHaveAttribute("title", "New");
  expect(second.style.width).toBe("25%");
  expect(second.style.background).toBe("blue");
});

test("segments worth nothing are left out", () => {
  render(
    <SplitBar
      label="Pipeline by stage"
      segments={[
        { value: 0, color: "red" },
        { value: 2, color: "blue" },
      ]}
    />,
  );
  expect(segments()).toHaveLength(1);
  expect(segments()[0]).toHaveStyle({ width: "100%" });
});

test("a bar with nothing in it is empty", () => {
  render(<SplitBar label="Pipeline by stage" segments={[{ value: 0, color: "red" }]} />);
  expect(segments()).toHaveLength(0);
});

test("the bar is 8 pixels high unless told otherwise", () => {
  const { rerender } = render(<SplitBar label="Bar" segments={[]} />);
  expect(screen.getByRole("img", { name: "Bar" })).toHaveStyle({ height: "8px" });
  rerender(<SplitBar label="Bar" segments={[]} height={4} />);
  expect(screen.getByRole("img", { name: "Bar" })).toHaveStyle({ height: "4px" });
});
