/**
 * Syria's score in Transparency International's Corruption Perceptions Index, from the results
 * spreadsheet TI publishes with each edition. Our World in Data carries the earlier editions (owid.ts)
 * but lags the newest, so this reads TI's own files from FIRST_EDITION on; where both have a year,
 * TI's wins.
 *
 * The spreadsheet's file name changes from year to year (CPI2024-Results-and-trends.xlsx,
 * CPI2025_Results.xlsx), so it is found through the link on the edition's page,
 * transparency.org/en/cpi/<year>. An edition is dated by the year it describes: CPI 2025 is 2025.
 * The current year's edition comes out the next February, so a missing page (404) for a year after
 * FIRST_EDITION is not an error.
 */
import type { Point } from "../../../src/pages/syria/reading";
import { HttpError, getBytes, getText } from "../http";
import { type SeriesMap, num } from "../series";
import { readXlsx } from "../xlsx";

export const FIRST_EDITION = 2025;
export const tiPage = (edition: number) => `https://www.transparency.org/en/cpi/${edition}`;

/** The results spreadsheet's URL in an edition's page, preferring one whose name has the year. */
export function findXlsx(html: string, edition: number): string | null {
  const links = [...new Set(html.match(/https:\/\/images\.transparencycdn\.org\/[^"'\s<>]+\.xlsx/g) ?? [])];
  return links.find((u) => u.includes(String(edition))) ?? links[0] ?? null;
}

/**
 * Syria's score in an edition's spreadsheet: the first sheet with a header row that has an "ISO3"
 * column and a score column for the edition ("CPI 2025 score", "CPI score 2024").
 */
export function parseCpiSheets(sheets: string[][][], edition: number): number | null {
  const isScore = (h: string) => /score/i.test(h) && h.includes(String(edition)) && !/error|change/i.test(h);
  for (const rows of sheets) {
    const h = rows.findIndex((r) => r.some((c) => c.trim() === "ISO3") && r.some(isScore));
    if (h < 0) continue;
    const iso = rows[h].findIndex((c) => c.trim() === "ISO3");
    const score = rows[h].findIndex(isScore);
    const row = rows.slice(h + 1).find((r) => r[iso]?.trim() === "SYR");
    const v = row ? num(row[score]) : NaN;
    if (Number.isFinite(v)) return v;
  }
  return null;
}

export async function fetchTi(now = new Date()): Promise<SeriesMap> {
  const points: Point[] = [];
  for (let edition = FIRST_EDITION; edition <= now.getUTCFullYear(); edition++) {
    let html: string;
    try {
      html = await getText(tiPage(edition));
    } catch (e) {
      if (edition > FIRST_EDITION && e instanceof HttpError && e.status === 404) break;
      throw e;
    }
    const url = findXlsx(html, edition);
    if (!url) throw new Error(`no results spreadsheet linked from ${tiPage(edition)}`);
    const score = parseCpiSheets(await readXlsx(await getBytes(url)), edition);
    if (score === null) throw new Error(`no ${edition} score for Syria in ${url}`);
    points.push([String(edition), score]);
  }
  return { cpi: points };
}
