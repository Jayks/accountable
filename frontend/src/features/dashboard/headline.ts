import { format } from "date-fns";

import { plural } from "../../shared/format";

type Input = { won_this_month: { value: number; last_month_value: number }; follow_ups: { overdue: boolean }[] };

export const greeting = (now: Date) => (now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening");

/** The percentage change this month against last, or null when last month had no wins (R10.0). */
export function monthChange(current: number, previous: number): number | null {
  return previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
}

/** The Won this month tile's change line, worded like the headline: "▲ 21% on last month", or "level with last month" at 0%. */
export function tileChange(change: number): { text: string; trend: "up" | "down" | "level" } {
  if (change === 0) return { text: "level with last month", trend: "level" };
  return { text: `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}% on last month`, trend: change > 0 ? "up" : "down" };
}

/** "Good afternoon. December is up 21% on November, with 4 follow-ups waiting on you." */
export function headline(data: Input, now: Date): string {
  return headlineParts(data, now).join("");
}

/** The headline split as [before, change, after]; the change ("up 21%") is the part drawn in italic Sea Green. */
export function headlineParts(data: Input, now: Date): [string, string, string] {
  const change = monthChange(data.won_this_month.value, data.won_this_month.last_month_value);
  const waiting = data.follow_ups.length;
  const overdue = data.follow_ups.filter((f) => f.overdue).length;
  const month = format(now, "MMMM");
  const previous = format(new Date(now.getFullYear(), now.getMonth() - 1, 1), "MMMM");

  const followUps = waiting === 0 ? "no follow-ups waiting on you" : `${plural(waiting, "follow-up")} waiting on you`;
  const tail = overdue === 0 && waiting > 0 ? " and nothing is overdue" : "";
  if (change === null) return [`${greeting(now)}. You have ${followUps}${tail}.`, "", ""];
  const delta = change === 0 ? "level" : `${change > 0 ? "up" : "down"} ${Math.abs(change)}%`;
  const against = change === 0 ? ` with ${previous}` : ` on ${previous}`;
  return [`${greeting(now)}. ${month} is `, delta, `${against}, with ${followUps}${tail}.`];
}
