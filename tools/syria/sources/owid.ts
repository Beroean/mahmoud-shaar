/**
 * Yearly indices for Syria from Our World in Data's grapher CSVs (keyless, whole-world files):
 * V-Dem's two indices, and the earlier editions of two indices whose latest editions are entered
 * by hand (content/syria/curated.yaml), Freedom House's total score and Transparency
 * International's CPI. The hand-entered figures win where both have a year.
 */
import { parse } from "csv-parse/sync";
import type { Point } from "../../../src/pages/syria/reading";
import { getText } from "../http";
import { type SeriesMap, num, toPoints } from "../series";

/** Indicator id → OWID grapher slug, for indices published as one series. */
export const SLUGS: Record<string, string> = {
  "vdem-electoral": "electoral-democracy-index",
  "vdem-rights": "human-rights-index-vdem",
  cpi: "ti-corruption-perception-index",
};
/**
 * Freedom House's 0–100 total is its political-rights score (0–40, which can go below 0) plus its
 * civil-liberties score (0–60); OWID publishes the two separately. Dated by the year they describe.
 */
const FH_PARTS = ["political-rights-score-fh", "civil-liberties-score-fh"];

/** Syria's yearly values from a grapher CSV (columns: Entity, Code, Year, <value>, …). */
export function parseOwid(csv: string): Point[] {
  const rows: string[][] = parse(csv, { bom: true, skip_empty_lines: true, relax_column_count: true });
  const [head, ...body] = rows;
  const code = head.indexOf("Code");
  const year = head.indexOf("Year");
  const value = 3;
  const out: Record<string, number> = {};
  for (const r of body) if (r[code] === "SYR" && Number.isFinite(num(r[value]))) out[r[year]] = num(r[value]);
  return toPoints(out);
}

/** Adds series year by year, keeping only years all of them have. */
export function sumByYear(parts: Point[][]): Point[] {
  const maps = parts.map((p) => new Map(p));
  return [...maps[0].keys()]
    .filter((y) => maps.every((m) => m.has(y)))
    .sort()
    .map((y): Point => [y, maps.reduce((s, m) => s + m.get(y)!, 0)]);
}

export async function fetchOwid(): Promise<SeriesMap> {
  const out: SeriesMap = {};
  for (const [id, slug] of Object.entries(SLUGS)) out[id] = parseOwid(await getText(`https://ourworldindata.org/grapher/${slug}.csv`));
  const fh: Point[][] = [];
  for (const slug of FH_PARTS) fh.push(parseOwid(await getText(`https://ourworldindata.org/grapher/${slug}.csv`)));
  out["fh-total"] = sumByYear(fh);
  return out;
}
