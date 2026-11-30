/** IOM DTM's displacement counts for Syria, from HDX (keyless; the DTM API serves no Syria data). */
import { parse } from "csv-parse/sync";
import { hdxCsv } from "../http";
import { type SeriesMap, num, toPoints } from "../series";

/**
 * People displaced, all of Syria, per round of IOM's national baseline assessment ("BA"). The file
 * also holds emergency tracking ("ETT") of particular crises, such as Suwayda in 2025, which counts
 * only the people that crisis displaced: those rows are left out. The national rows are split by
 * reason and governorate of origin, so they are summed per reporting date; a month with two rounds
 * keeps the later one.
 */
export function parseDtm(csv: string): SeriesMap {
  const rows: Record<string, string>[] = parse(csv, { columns: true, bom: true, skip_empty_lines: true, relax_column_count: true });
  const byDate = new Map<string, number>();
  for (const r of rows) {
    if (r.admin0Pcode !== "SYR" || r.adminLevel !== "0" || r.assessmentType !== "BA") continue;
    const v = num(r.numPresentIdpInd);
    if (!Number.isFinite(v)) continue;
    const d = (r.reportingDate ?? "").slice(0, 10);
    byDate.set(d, (byDate.get(d) ?? 0) + v);
  }
  const byMonth = new Map<string, number>();
  for (const d of [...byDate.keys()].sort()) byMonth.set(d.slice(0, 7), byDate.get(d)!);
  return { "idps-dtm": toPoints(byMonth) };
}

export async function fetchDtm(): Promise<SeriesMap> {
  return parseDtm(await hdxCsv("syr-iom-dtm-from-api", /\.csv$|admin levels/i));
}
