/** Dates on the Syria tracker's charts. */
import type { Point } from "./reading";

/** Figures from this date on are drawn; the full record is in the table. */
export const CHART_FROM = "2000";

/** A figure's date as a time: a year's middle, a month's middle, or the day itself. */
export function toTime(d: string): number {
  const [y, m, day] = d.split("-").map(Number);
  if (!m) return Date.UTC(y, 6, 1);
  if (!day) return Date.UTC(y, m - 1, 15);
  return Date.UTC(y, m - 1, day);
}

export const shown = (points: Point[]) => points.filter(([d]) => d >= CHART_FROM);

/** The next month, as "YYYY-MM". */
export function nextMonth(d: string): string {
  const [y, m] = d.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}
