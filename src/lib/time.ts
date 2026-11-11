// Узбекистан: UTC+5, без перехода на летнее время. Границы «сегодня» и «месяц» считаются по Ташкенту.
const OFFSET = 5 * 3600 * 1000;

export function tashkentRanges(now = new Date()) {
  const t = new Date(now.getTime() + OFFSET);
  const y = t.getUTCFullYear(), m = t.getUTCMonth(), d = t.getUTCDate();
  return { dayStart: new Date(Date.UTC(y, m, d) - OFFSET), monthStart: new Date(Date.UTC(y, m, 1) - OFFSET) };
}

export type Period = "today" | "week" | "month" | "prevMonth";
export const PERIODS: Period[] = ["today", "week", "month", "prevMonth"];

/** Границы периода по Ташкенту: [from, to). */
export function periodRange(period: Period, now = new Date()) {
  const { dayStart, monthStart } = tashkentRanges(now);
  const DAY = 24 * 3600 * 1000;
  if (period === "today") return { from: dayStart, to: new Date(dayStart.getTime() + DAY) };
  if (period === "week") return { from: new Date(dayStart.getTime() - 6 * DAY), to: new Date(dayStart.getTime() + DAY) };
  if (period === "month") return { from: monthStart, to: new Date(dayStart.getTime() + DAY) };
  const t = new Date(monthStart.getTime() + OFFSET);
  const prev = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1) - OFFSET);
  return { from: prev, to: monthStart };
}
