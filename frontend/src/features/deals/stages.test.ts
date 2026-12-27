import { BY_KEY, isOpenStage, OPEN_STAGES, stageLabel, STAGES, usualProbability } from "./stages";

test("stages run in the order of the board", () => {
  expect(STAGES.map((s) => s.key)).toEqual(["new", "qualified", "proposal", "negotiation", "won", "lost"]);
  expect(OPEN_STAGES.map((s) => s.key)).toEqual(["new", "qualified", "proposal", "negotiation"]);
});

test("usual probabilities", () => {
  expect(STAGES.map((s) => s.probability)).toEqual([10, 25, 50, 75, 100, 0]);
  expect(usualProbability("proposal")).toBe(50);
});

test("only Won and Lost are closed", () => {
  expect(STAGES.filter((s) => !s.isOpen).map((s) => s.key)).toEqual(["won", "lost"]);
});

test("colors follow the spec (C2)", () => {
  expect(BY_KEY.new.color).toBe("#06D6A0");
  expect(BY_KEY.qualified.color).toBe("#FFC145");
  expect(BY_KEY.proposal.color).toBe("#F78C6B");
  expect(BY_KEY.negotiation.color).toBe("#118AB2");
  expect(BY_KEY.won.color).toBe("#073B4C");
  expect(BY_KEY.lost.color).toBe("#9AAEB4");
});

test("a stage's label comes from its key, and an unknown key shows as itself", () => {
  expect(stageLabel("negotiation")).toBe("Negotiation");
  expect(stageLabel("archived")).toBe("archived");
});

test("an unknown stage counts as closed", () => {
  expect(isOpenStage("new")).toBe(true);
  expect(isOpenStage("won")).toBe(false);
  expect(isOpenStage("archived")).toBe(false);
});
