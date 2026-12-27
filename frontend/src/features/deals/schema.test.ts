import examples from "../../../../test-data/validation-examples.json";
import { dealSchema } from "./schema";

const ok = {
  name: "Renewal",
  organization_id: "1",
  contact_id: "2",
  stage: "new",
  value: "5000",
  probability: "10",
  close_date: "2027-01-15",
  lost_reason: "",
};
const fields = (v: object) => (dealSchema.safeParse(v).error?.issues ?? []).map((i) => String(i.path[0]));

test("valid deal is parsed into numbers", () => {
  const parsed = dealSchema.safeParse(ok);
  expect(parsed.success).toBe(true);
  expect(parsed.data).toMatchObject({ organization_id: 1, contact_id: 2, value: 5000, probability: 10 });
});

test.each(["name", "organization_id", "contact_id", "value", "probability", "close_date"])(
  "%s is required",
  (field) => {
    expect(fields({ ...ok, [field]: "" })).toEqual([field]);
  },
);

test.each(examples.value.valid)("value %j accepted", (value) => {
  expect(dealSchema.safeParse({ ...ok, value }).success).toBe(true);
});
test.each(examples.value.invalid.filter((v) => v !== ""))("value %j rejected", (value) => {
  expect(fields({ ...ok, value })).toEqual(["value"]);
});
test.each(examples.probability.valid)("probability %j accepted", (probability) => {
  expect(dealSchema.safeParse({ ...ok, probability }).success).toBe(true);
});
test.each(examples.probability.invalid)("probability %j rejected", (probability) => {
  expect(fields({ ...ok, probability })).toEqual(["probability"]);
});

test("the value message names the range", () => {
  const issue = dealSchema.safeParse({ ...ok, value: "100000001" }).error?.issues[0];
  expect(issue?.message).toBe("Enter a whole number from 0 to 100,000,000");
});

test("an unknown stage or a badly formed date is rejected", () => {
  expect(fields({ ...ok, stage: "maybe" })).toEqual(["stage"]);
  expect(fields({ ...ok, close_date: "01/15/2027" })).toEqual(["close_date"]);
});

test("the lost reason has a length limit", () => {
  expect(fields({ ...ok, lost_reason: "x".repeat(examples.lengths.text + 1) })).toEqual(["lost_reason"]);
});
