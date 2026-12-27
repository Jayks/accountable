import examples from "../../../../test-data/validation-examples.json";
import { organizationSchema } from "./schema";

const ok = { name: "Acme", website: "", industry: "", notes: "" };
const fields = (v: object) =>
  Object.keys(Object.fromEntries((organizationSchema.safeParse(v).error?.issues ?? []).map((i) => [i.path[0], 1])));

test("a name is required", () => {
  expect(organizationSchema.safeParse(ok).success).toBe(true);
  expect(fields({ ...ok, name: "  " })).toEqual(["name"]);
});

test.each(Object.keys(examples.website.valid))("website %j accepted", (website) => {
  expect(organizationSchema.safeParse({ ...ok, website }).success).toBe(true);
});
test.each(examples.website.invalid)("website %j rejected", (website) => {
  expect(fields({ ...ok, website })).toEqual(["website"]);
});

test("length limits", () => {
  expect(organizationSchema.safeParse({ ...ok, name: "x".repeat(examples.lengths.name) }).success).toBe(true);
  expect(fields({ ...ok, name: "x".repeat(examples.lengths.name + 1) })).toEqual(["name"]);
  expect(fields({ ...ok, notes: "x".repeat(examples.lengths.text + 1) })).toEqual(["notes"]);
});
