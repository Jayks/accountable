import examples from "../../../../test-data/validation-examples.json";
import { contactSchema } from "./schema";

const ok = { name: "Ann", email: "ann@acme.com", organization_id: "3", phone: "", job_title: "", status: "lead" };
const fields = (v: object) => (contactSchema.safeParse(v).error?.issues ?? []).map((i) => String(i.path[0]));

test("valid contact", () => {
  const parsed = contactSchema.safeParse(ok);
  expect(parsed.success).toBe(true);
  expect(parsed.data?.organization_id).toBe(3);
});

test.each(["name", "email", "organization_id"])("%s is required", (field) => {
  expect(fields({ ...ok, [field]: "" })).toEqual([field]);
});

test.each(examples.email.invalid.filter((e) => e !== ""))("email %j rejected", (email) => {
  expect(fields({ ...ok, email })).toEqual(["email"]);
});
test.each(examples.email.valid)("email %j accepted", (email) => {
  expect(contactSchema.safeParse({ ...ok, email }).success).toBe(true);
});
test.each(examples.phone.invalid)("phone %j rejected", (phone) => {
  expect(fields({ ...ok, phone })).toEqual(["phone"]);
});
test.each(examples.phone.valid)("phone %j accepted", (phone) => {
  expect(contactSchema.safeParse({ ...ok, phone }).success).toBe(true);
});

test("status must be one of the three", () => {
  expect(fields({ ...ok, status: "vip" })).toEqual(["status"]);
});

test("length limits", () => {
  expect(fields({ ...ok, name: "x".repeat(examples.lengths.name + 1) })).toEqual(["name"]);
  expect(fields({ ...ok, job_title: "x".repeat(examples.lengths.name + 1) })).toEqual(["job_title"]);
});
