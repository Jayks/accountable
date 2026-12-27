import { yearUnder } from "./charts/months";
import { headline, monthChange, tileChange } from "./headline";

const at = (h: number) => new Date(2026, 11, 26, h, 0);
const data = (current: number, previous: number, followUps: boolean[] = []) => ({
  won_this_month: { value: current, last_month_value: previous },
  follow_ups: followUps.map((overdue) => ({ overdue })),
});

describe("headline", () => {
  it("greets by the time of day", () => {
    expect(headline(data(1, 1), at(9))).toMatch(/^Good morning/);
    expect(headline(data(1, 1), at(11))).toMatch(/^Good morning/);
    expect(headline(data(1, 1), at(12))).toMatch(/^Good afternoon/);
    expect(headline(data(1, 1), at(17))).toMatch(/^Good afternoon/);
    expect(headline(data(1, 1), at(18))).toMatch(/^Good evening/);
  });
  it("says up, with the follow-ups waiting", () => {
    expect(headline(data(121, 100, [true, true, false, false]), at(14))).toBe(
      "Good afternoon. December is up 21% on November, with 4 follow-ups waiting on you.",
    );
  });
  it("says down when behind last month", () => {
    expect(headline(data(50, 100, [true]), at(14))).toBe(
      "Good afternoon. December is down 50% on November, with 1 follow-up waiting on you.",
    );
  });
  it("says level when equal", () => {
    expect(headline(data(100, 100, [true]), at(14))).toContain("level with November");
  });
  it("leaves out the comparison when last month had no wins", () => {
    expect(headline(data(100, 0, [true]), at(14))).toBe("Good afternoon. You have 1 follow-up waiting on you.");
  });
  it("says nothing is overdue when no follow-up is", () => {
    expect(headline(data(121, 100, [false, false]), at(14))).toBe(
      "Good afternoon. December is up 21% on November, with 2 follow-ups waiting on you and nothing is overdue.",
    );
  });
  it("copes with no follow-ups", () => {
    expect(headline(data(121, 100), at(14))).toBe(
      "Good afternoon. December is up 21% on November, with no follow-ups waiting on you.",
    );
  });
  it("last month is December in January", () => {
    expect(headline(data(2, 1), new Date(2027, 0, 5, 10))).toContain("January is up 100% on December");
  });
});

it("monthChange rounds and needs a previous month", () => {
  expect(monthChange(121, 100)).toBe(21);
  expect(monthChange(5, 0)).toBeNull();
});

it("the Won this month tile says level at 0%, as the headline does", () => {
  expect(headline(data(100, 100), at(9))).toContain("level with November");
  expect(tileChange(0)).toEqual({ text: "level with last month", trend: "level" });
  expect(tileChange(21)).toEqual({ text: "▲ 21% on last month", trend: "up" });
  expect(tileChange(-4)).toEqual({ text: "▼ 4% on last month", trend: "down" });
});

it("the revenue chart's axis shows the year under January only", () => {
  expect(yearUnder("2026-01")).toBe("2026");
  expect(yearUnder("2026-02")).toBe("");
  expect(yearUnder("2025-12")).toBe("");
});
