// Email, website and phone rules (R5.5). The same rules, written once more, in backend/app/core/validators.py.
import { z } from "zod";

// \s and trim() here use the same whitespace characters that backend/app/core/validators.py writes out as WS.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const WEBSITE = /^(https?:\/\/)?([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}(:[0-9]+)?([/?#]\S*)?$/;
const PHONE = /^[0-9 +\-().]{7,20}$/;
const PHONE_MIN_DIGITS = 7;
const WHOLE = /^-?\d+$/;

export const NAME_MAX = 120;
export const TEXT_MAX = 5000;

export const isEmail = (value: string) => EMAIL.test(value.trim());
export const isWebsite = (value: string) => WEBSITE.test(value.trim());
/** 7 to 20 characters of digits, spaces, + - ( ) and ., at least 7 of them digits. */
export const isPhone = (value: string) => {
  const v = value.trim();
  return PHONE.test(v) && v.replace(/\D/g, "").length >= PHONE_MIN_DIGITS;
};

/** What the backend stores for a website: `https://` added when there's no scheme. */
export const withScheme = (website: string) => (/^https?:\/\//.test(website) ? website : `https://${website}`);

/** Length in characters (code points), as the backend counts it, not UTF-16 units. */
const charCount = (value: string) => [...value].length;

export const REQUIRED = "This field is required";
const tooLong = (n: number) => `Keep it to ${n.toLocaleString("en-US")} characters or fewer`;

export const requiredText = (max = NAME_MAX) =>
  z
    .string()
    .trim()
    .min(1, REQUIRED)
    .refine((v) => charCount(v) <= max, tooLong(max));
export const optionalText = (max = NAME_MAX) =>
  z
    .string()
    .trim()
    .refine((v) => charCount(v) <= max, tooLong(max));

/** A trimmed string with one rule that returns the message to show, or null when it is fine. */
const checked = (check: (value: string) => string | null) =>
  z
    .string()
    .trim()
    .transform((value, ctx) => {
      const message = check(value);
      if (message) {
        ctx.issues.push({ code: "custom", message, input: value });
        return z.NEVER;
      }
      return value;
    });

export const emailField = () =>
  checked((v) =>
    v === "" ? REQUIRED : charCount(v) > 254 ? tooLong(254) : !isEmail(v) ? "Enter an email address" : null,
  );

/** Optional: blank is fine. The length limit applies after `https://` is added, as on the backend. */
export const websiteField = () =>
  checked((v) =>
    v === ""
      ? null
      : !isWebsite(v)
        ? "Enter a website such as acme.com"
        : charCount(withScheme(v)) > NAME_MAX * 2
          ? tooLong(NAME_MAX * 2)
          : null,
  );

export const phoneField = () =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || isPhone(v), "Enter a phone number with 7 to 20 digits, spaces or + - ( ) .");

/** A required whole number from `low` to `high`. Form inputs give strings, so it is parsed here. */
export const wholeNumber = (low: number, high: number) =>
  z.union([z.string(), z.number()]).transform((input, ctx) => {
    const fail = (message: string) => {
      ctx.issues.push({ code: "custom", message, input });
      return z.NEVER;
    };
    const text = typeof input === "string" ? input.trim() : input;
    if (text === "") return fail(REQUIRED);
    // Plain digits only: Number() would also take "1e6", "0x10" and "1.0".
    if (typeof text === "string" && !WHOLE.test(text)) return fail("Enter a whole number");
    const n = Number(text);
    if (!Number.isSafeInteger(n)) return fail("Enter a whole number");
    if (n < low || n > high)
      return fail(`Enter a whole number from ${low.toLocaleString("en-US")} to ${high.toLocaleString("en-US")}`);
    return n;
  });

export const dateField = () =>
  checked((v) => (v === "" ? REQUIRED : /^\d{4}-\d{2}-\d{2}$/.test(v) ? null : "Enter a date"));

/** A required link to another record: the select holds "" until something is chosen. */
export const idField = () =>
  z
    .union([z.string(), z.number()])
    .refine((v) => v !== "" && v !== null && v !== undefined, REQUIRED)
    .transform((v) => Number(v));

/** An optional link: "" means none. */
export const idOrBlank = () =>
  z.union([z.string(), z.number(), z.null()]).transform((v) => (v === "" || v === null ? null : Number(v)));
