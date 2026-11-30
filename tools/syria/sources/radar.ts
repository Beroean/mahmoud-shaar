/**
 * Cloudflare Radar (needs CF_RADAR_TOKEN): weekly internet traffic from Syria. Radar returns each
 * request's series scaled to its own maximum (MIN0_MAX) and allows about a year per request, so
 * the build asks for overlapping yearly windows, joins them by the ratio over their shared weeks
 * (the scaling is a plain multiplication, so the ratio carries over exactly), and rebases the result
 * so the year before the fall averages 100.
 */
import type { Point } from "../../../src/pages/syria/reading";
import { getJson } from "../http";
import { type SeriesMap, median, rebase, round } from "../series";

/** Radar has no figures for Syria before 2022. */
const START = "2022-01-01";
/** Days per window; Radar refuses windows over ~374 days. Windows overlap by OVERLAP days. */
const WINDOW = 360;
const OVERLAP = 60;

const day = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: string, n: number) => day(new Date(Date.parse(d) + n * 86_400_000));

export function windows(now: Date): [string, string][] {
  const out: [string, string][] = [];
  const end = day(now);
  for (let from = START; from < end; from = addDays(from, WINDOW - OVERLAP)) {
    const to = addDays(from, WINDOW) < end ? addDays(from, WINDOW) : end;
    out.push([from, to]);
    if (to === end) break;
  }
  return out;
}

/** Joins windows of the same series, each on its own scale, onto the first window's scale. */
export function splice(parts: Point[][]): Point[] {
  const out = new Map<string, number>(parts[0] ?? []);
  for (const part of parts.slice(1)) {
    const shared = part.filter(([d]) => out.has(d));
    if (!shared.length) throw new Error("Radar windows don't overlap");
    const k = median(shared.map(([d, v]) => out.get(d)! / v).filter(Number.isFinite));
    for (const [d, v] of part) if (!out.has(d)) out.set(d, v * k);
  }
  return [...out].sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, v]): Point => [d, round(v)]);
}

interface Res {
  result: { serie_0: { timestamps: string[]; values: string[] } };
}

/** A week is kept only if it is complete: Radar's last bucket can be partial. */
export function toWeekly(r: Res, to: string): Point[] {
  const { timestamps, values } = r.result.serie_0;
  return timestamps
    .map((t, i): Point => [t.slice(0, 10), Number(values[i])])
    .filter(([d, v]) => Number.isFinite(v) && v > 0 && addDays(d, 7) <= to);
}

export async function fetchRadar(token: string, now = new Date()): Promise<SeriesMap> {
  const parts: Point[][] = [];
  for (const [from, to] of windows(now)) {
    const q = new URLSearchParams({
      location: "SY",
      dateStart: `${from}T00:00:00Z`,
      dateEnd: `${to}T00:00:00Z`,
      aggInterval: "1w",
      normalization: "MIN0_MAX",
      format: "json",
    });
    const r = await getJson<Res>(`https://api.cloudflare.com/client/v4/radar/netflows/timeseries?${q}`, {
      Authorization: `Bearer ${token}`,
    });
    parts.push(toWeekly(r, to));
  }
  return { "internet-traffic": rebase(splice(parts)) };
}
