// Email, website and phone rules (R5.5). The same rules, written once more, in backend/app/core/validators.py.
import { z } from "zod";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const WEBSITE = /^(https?:\/\/)?([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}(:\d+)?([/?#]\S*)?$/;
const PHONE = /^[0-9 +\-().]{7,20}$/;

export const NAME_MAX = 120;
export const TEXT_MAX = 5000;

export const isEmail = (value: string) => EMAIL.test(value.trim());
export const isWebsite = (value: string) => WEBSITE.test(value.trim());
export const isPhone = (value: string) => PHONE.test(value.trim());

export const REQUIRED = "This field is required";
const tooLong = (n: number) => `Keep it to ${n.toLocaleString("en-US")} characters or fewer`;

export const requiredText = (max = NAME_MAX) => z.string().trim().min(1, REQUIRED).max(max, tooLong(max));
export const optionalText = (max = NAME_MAX) => z.string().trim().max(max, tooLong(max));

export const emailField = () =>
  z.string().trim().min(1, REQUIRED).refine(isEmail, "Enter an email address").max(254, tooLong(254));

/** Optional: blank is fine. */
export const websiteField = () =>
  z.string().trim().refine((v) => v === "" || isWebsite(v), "Enter a website such as acme.com").max(NAME_MAX * 2, tooLong(NAME_MAX * 2));

export const phoneField = () =>
  z.string().trim().refine((v) => v === "" || isPhone(v), "Enter a phone number with 7 to 20 digits, spaces or + - ( ) .");

/** A required whole number from `low` to `high`. Form inputs give strings, so it is parsed here. */
export const wholeNumber = (low: number, high: number) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === "string" ? v.trim() : v))
    .refine((v) => v !== "", REQUIRED)
    .transform((v) => (typeof v === "number" ? v : Number(v)))
    .refine((v) => Number.isInteger(v), "Enter a whole number")
    .refine((v) => v >= low && v <= high, `Enter a whole number from ${low.toLocaleString("en-US")} to ${high.toLocaleString("en-US")}`);

export const dateField = () =>
  z.string().min(1, REQUIRED).regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date");

/** A required link to another record: the select holds "" until something is chosen. */
export const idField = () =>
  z
    .union([z.string(), z.number()])
    .refine((v) => v !== "" && v !== null && v !== undefined, REQUIRED)
    .transform((v) => Number(v));
