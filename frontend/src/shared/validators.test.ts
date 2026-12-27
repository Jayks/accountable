import examples from "../../../test-data/validation-examples.json";
import {
  emailField,
  isEmail,
  isPhone,
  isWebsite,
  phoneField,
  requiredText,
  websiteField,
  wholeNumber,
} from "./validators";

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

test("the website limit counts the https:// the backend adds", () => {
  const domain = (n: number) => `acme.com/${"a".repeat(n - "acme.com/".length)}`;
  expect(websiteField().safeParse(domain(232)).success).toBe(true); // 240 with https://
  expect(websiteField().safeParse(domain(233)).error?.issues[0].message).toBe("Keep it to 240 characters or fewer");
  expect(websiteField().safeParse(`https://${domain(232)}`).success).toBe(true);
});

test("text limits count characters, not UTF-16 units, as the backend does", () => {
  expect(requiredText(120).safeParse("😀".repeat(120)).success).toBe(true);
  expect(requiredText(120).safeParse("😀".repeat(121)).success).toBe(false);
});

test("whole numbers are plain digits, not JavaScript number syntax", () => {
  const field = wholeNumber(0, 100_000_000);
  for (const text of ["1e6", "0x10", "1.0", "1_000", "Infinity"]) expect(field.safeParse(text).success).toBe(false);
  expect(field.safeParse(" 5000 ").data).toBe(5000);
  expect(field.safeParse(5000).data).toBe(5000);
});

test("the email limit counts characters, as the backend does", () => {
  const email = (n: number) => `${"😀".repeat(n - "@b.co".length)}@b.co`;
  expect(emailField().safeParse(email(254)).success).toBe(true);
  expect(emailField().safeParse(email(255)).success).toBe(false);
});
