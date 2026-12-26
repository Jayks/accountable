import { format } from "date-fns";

import type { Month } from "../api";

const date = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1);
export const monthLong = (key: string) => format(date(key), "MMMM yyyy");
export const monthShort = (key: string) => format(date(key), "MMM");
export const monthLetter = (key: string) => format(date(key), "MMMMM");

/** The year shown under January on the revenue chart's axis, and nothing under the other months. */
export const yearUnder = (key: string) => (key.slice(5, 7) === "01" ? key.slice(0, 4) : "");

export type Point = Month & { label: string; long: string; year: string };
export const points = (months: Month[]): Point[] =>
  months.map((m) => ({ ...m, label: monthShort(m.month), long: monthLong(m.month), year: yearUnder(m.month) }));
