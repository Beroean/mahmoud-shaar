/**
 * Syria's rank in Reporters Without Borders' World Press Freedom Index, from the CSV RSF publishes
 * for each edition (keyless, the whole world in one file of about 180 rows).
 *
 * An edition is dated by the year it mostly describes: the 2026 edition covers 2025. Only editions
 * from 2013 on are read: since then each has described the year before it, while earlier ones
 * covered other periods. The current year's edition comes out in the spring; until then its file
 * is missing (404), which is not an error.
 */
import { parse } from "csv-parse/sync";
import type { Point } from "../../../src/pages/syria/reading";
import { HttpError, getText } from "../http";
import { type SeriesMap, num } from "../series";

export const FIRST_EDITION = 2013;
export const rsfUrl = (edition: number) => `https://rsf.org/sites/default/files/import_classement/${edition}.csv`;

/**
 * Syria's rank in one edition's CSV. Two layouts are in use: up to 2021 "Year (N);ISO;Rank N;…",
 * from 2022 "ISO;Score;Rank;…". Both are semicolon-separated.
 */
export function parseRsf(csv: string): number | null {
  const rows: string[][] = parse(csv, { bom: true, delimiter: ";", skip_empty_lines: true, relax_column_count: true, relax_quotes: true });
  const [head, ...body] = rows;
  const iso = head.findIndex((h) => h.trim() === "ISO");
  const rank = head.findIndex((h) => /^Rank( N)?$/.test(h.trim()));
  if (iso < 0 || rank < 0) throw new Error(`RSF CSV has no ISO or Rank column (header: ${head.slice(0, 4).join(";")})`);
  const row = body.find((r) => r[iso]?.trim() === "SYR");
  const v = row ? num(row[rank]) : NaN;
  return Number.isFinite(v) ? v : null;
}

export async function fetchRsf(now = new Date()): Promise<SeriesMap> {
  const points: Point[] = [];
  const latest = now.getUTCFullYear();
  for (let edition = FIRST_EDITION; edition <= latest; edition++) {
    let csv: string;
    try {
      csv = await getText(rsfUrl(edition));
    } catch (e) {
      if (edition === latest && e instanceof HttpError && e.status === 404) break;
      throw e;
    }
    const rank = parseRsf(csv);
    if (rank === null) throw new Error(`no rank for Syria in RSF's ${edition} edition`);
    points.push([String(edition - 1), rank]);
  }
  return { "rsf-rank": points };
}
