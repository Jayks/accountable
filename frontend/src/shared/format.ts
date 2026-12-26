import { format, isSameDay, addDays, parseISO } from "date-fns";

const money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** `$48,500` in tables and cards (R12.5). */
export function money(value: number): string {
  return money0.format(value);
}

/** `$48.5K` or `$1.2M` in chart axes and headline tiles. */
export function compactMoney(value: number): string {
  const abs = Math.abs(value);
  const trim = (n: number) => String(Number(n.toFixed(1)));
  let text: string;
  if (abs >= 1_000_000) text = `${trim(abs / 1_000_000)}M`;
  else if (abs >= 1_000) {
    const k = Number((abs / 1_000).toFixed(1));
    text = k >= 1000 ? `${trim(abs / 1_000_000)}M` : `${trim(abs / 1_000)}K`;
  } else text = String(Math.round(abs));
  return `${value < 0 ? "-" : ""}$${text}`;
}

/** A mailto: link for exactly this address: `?`, `&` and the like can't add a Cc, a subject or a body. */
export function mailtoHref(email: string): string {
  return `mailto:${email.split("@").map(encodeURIComponent).join("@")}`;
}

export function plural(count: number, word: string, many = `${word}s`): string {
  return `${count} ${count === 1 ? word : many}`;
}

export function toDate(value: string): Date {
  return parseISO(value); // a date-only string is read as a local date
}

export function isoDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function todayISO(now: Date = new Date()): string {
  return isoDate(now);
}

export function addDaysISO(iso: string, days: number): string {
  return isoDate(addDays(toDate(iso), days));
}

/** `Dec 26, 2026`, or Today, Yesterday and Tomorrow when close. */
export function formatDate(value: string, now: Date = new Date()): string {
  const date = toDate(value);
  if (isSameDay(date, now)) return "Today";
  if (isSameDay(date, addDays(now, -1))) return "Yesterday";
  if (isSameDay(date, addDays(now, 1))) return "Tomorrow";
  return format(date, "MMM d, yyyy");
}

/** `Dec 18`, for cards where space is tight. */
export function shortDate(value: string): string {
  return format(toDate(value), "MMM d");
}

/** `Today, 10:42`, `Yesterday, 16:20` or `Dec 24, 11:05`. */
export function formatDateTime(value: string, now: Date = new Date()): string {
  const date = toDate(value);
  const time = format(date, "HH:mm");
  if (isSameDay(date, now)) return `Today, ${time}`;
  if (isSameDay(date, addDays(now, -1))) return `Yesterday, ${time}`;
  return `${format(date, date.getFullYear() === now.getFullYear() ? "MMM d" : "MMM d, yyyy")}, ${time}`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}
