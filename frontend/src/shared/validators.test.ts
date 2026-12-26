import examples from "../../../test-data/validation-examples.json";
import { emailField, isEmail, isPhone, isWebsite, phoneField, websiteField } from "./validators";

// The same examples as backend/tests/core/test_validators.py.

test.each(examples.email.valid)("email %s is accepted", (v) => {
  expect(isEmail(v)).toBe(true);
  expect(emailField().safeParse(v).success).toBe(true);
});
test.each(examples.email.invalid)("email %j is rejected", (v) => {
  expect(isEmail(v)).toBe(false);
  expect(emailField().safeParse(v).success).toBe(false);
});

test.each(Object.keys(examples.website.valid))("website %j is accepted", (v) => {
  expect(isWebsite(v)).toBe(true);
  expect(websiteField().safeParse(v).success).toBe(true);
});
test.each(examples.website.invalid)("website %j is rejected", (v) => {
  expect(isWebsite(v)).toBe(false);
  expect(websiteField().safeParse(v).success).toBe(false);
});

test.each(examples.phone.valid)("phone %s is accepted", (v) => {
  expect(isPhone(v)).toBe(true);
  expect(phoneField().safeParse(v).success).toBe(true);
});
test.each(examples.phone.invalid)("phone %s is rejected", (v) => {
  expect(isPhone(v)).toBe(false);
  expect(phoneField().safeParse(v).success).toBe(false);
});

test("optional website and phone may be blank", () => {
  expect(websiteField().safeParse("").success).toBe(true);
  expect(phoneField().safeParse("  ").success).toBe(true);
});

test("messages say what is wrong", () => {
  expect(emailField().safeParse("").error?.issues[0].message).toBe("This field is required");
  expect(emailField().safeParse("nope").error?.issues[0].message).toBe("Enter an email address");
});
