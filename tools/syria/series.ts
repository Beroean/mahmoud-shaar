/** Small helpers shared by the Syria source modules. */
import type { Point } from "../../src/pages/syria/reading";

export type SeriesMap = Record<string, Point[]>;

/** Fractions to 6 significant digits, as the World Bank build does; whole counts stay as published. */
export const round = (v: number) => (Number.isInteger(v) ? v : Number(v.toPrecision(6)));

/** A map of date → value as sorted points, rounded. */
export function toPoints(byDate: Map<string, number> | Record<string, number>): Point[] {
  const entries = byDate instanceof Map ? [...byDate.entries()] : Object.entries(byDate);
  return entries
    .filter(([, v]) => Number.isFinite(v))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([d, v]): Point => [d, round(v)]);
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** A number from a CSV/JSON cell, or NaN for "", "-", null and the like. */
export function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v !== "string" || v.trim() === "" || v.trim() === "-") return NaN;
  return Number(v.replace(/,/g, ""));
}

/** A feed's history with hand-entered figures on top: the hand-entered one wins on a shared date. */
export function overlay(history: Point[], entered: Point[]): Point[] {
  const out = new Map(history);
  for (const [d, v] of entered) out.set(d, v);
  return [...out].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Points whose month is in the year before the fall (Dec 2023 – Nov 2024). */
export const inBaseYear = (d: string) => d.slice(0, 7) >= "2023-12" && d.slice(0, 7) <= "2024-11";

/** Rebases a series so that its average over the year before the fall is 100. */
export function rebase(points: Point[]): Point[] {
  const base = points.filter(([d]) => inBaseYear(d));
  if (!base.length) return [];
  const b = base.reduce((s, [, v]) => s + v, 0) / base.length;
  return points.map(([d, v]): Point => [d, round((v / b) * 100)]);
}
