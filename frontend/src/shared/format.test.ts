import {
  addDaysISO,
  compactMoney,
  formatDate,
  formatDateTime,
  initials,
  mailtoHref,
  money,
  plural,
  shortDate,
} from "./format";

const NOW = new Date(2026, 11, 26, 14, 30); // Dec 26, 2026

describe("money", () => {
  test("full money has the dollar sign and thousands separators", () => {
    expect(money(48500)).toBe("$48,500");
    expect(money(0)).toBe("$0");
    expect(money(100_000_000)).toBe("$100,000,000");
  });

  test("compact money", () => {
    expect(compactMoney(48500)).toBe("$48.5K");
    expect(compactMoney(12000)).toBe("$12K");
    expect(compactMoney(1_200_000)).toBe("$1.2M");
    expect(compactMoney(1_000_000)).toBe("$1M");
    expect(compactMoney(0)).toBe("$0");
    expect(compactMoney(950)).toBe("$950");
    expect(compactMoney(999_960)).toBe("$1M");
    expect(compactMoney(250_000_000)).toBe("$250M");
  });
});

describe("dates", () => {
  test("a date reads as Dec 26, 2026", () => {
    expect(formatDate("2026-12-18", NOW)).toBe("Dec 18, 2026");
    expect(formatDate("2027-01-02", NOW)).toBe("Jan 2, 2027");
  });

  test("Today, Yesterday and Tomorrow when close", () => {
    expect(formatDate("2026-12-26", NOW)).toBe("Today");
    expect(formatDate("2026-12-25", NOW)).toBe("Yesterday");
    expect(formatDate("2026-12-27", NOW)).toBe("Tomorrow");
  });

  test("short dates and date-times", () => {
    expect(shortDate("2026-12-18")).toBe("Dec 18");
    expect(formatDateTime("2026-12-26T10:42:00", NOW)).toBe("Today, 10:42");
    expect(formatDateTime("2026-12-25T16:20:00", NOW)).toBe("Yesterday, 16:20");
    expect(formatDateTime("2026-12-24T11:05:00", NOW)).toBe("Dec 24, 11:05");
  });

  test("adding days crosses month and year ends", () => {
    expect(addDaysISO("2026-12-26", 30)).toBe("2027-01-25");
  });
});

test("plural and initials", () => {
  expect(plural(1, "contact")).toBe("1 contact");
  expect(plural(3, "contact")).toBe("3 contacts");
  expect(plural(2, "activity", "activities")).toBe("2 activities");
  expect(initials("Priya Raman")).toBe("PR");
  expect(initials("Cher")).toBe("C");
  expect(initials(null)).toBe("?");
});

test("mailtoHref keeps an address to itself", () => {
  expect(mailtoHref("ann@acme.com")).toBe("mailto:ann@acme.com");
  expect(mailtoHref("x@y.com?cc=eve%40evil.com&subject=Hi")).toBe(
    "mailto:x@y.com%3Fcc%3Deve%2540evil.com%26subject%3DHi",
  );
});
