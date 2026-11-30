/**
 * UCDP's Georeferenced Event Dataset for Syria, from HDX (keyless): deaths in organised violence
 * (fighting between armed groups, and violence against civilians) per month since 2000. UCDP
 * checks and publishes a year's events in the middle of the next year, so the series ends earlier
 * than ACLED's; its history goes back much further (ACLED covers Syria only from 2017).
 */
import { parse } from "csv-parse/sync";
import { nextMonth } from "../../../src/pages/syria/time";
import { hdxCsv } from "../http";
import { type SeriesMap, num, toPoints } from "../series";

const FROM = "2000-01";

/**
 * Best-estimate deaths per month from the event rows. Some rows are reports covering weeks or
 * months (a toll for a whole siege, say); their deaths are spread evenly over the months from
 * date_start to date_end, rather than all put in the first month, which would make false spikes.
 * The dataset covers every month up to the end of its last year, so a month with no events is a
 * month with no recorded deaths, and counts as 0.
 */
export function parseUcdp(csv: string): SeriesMap {
  const rows: Record<string, string>[] = parse(csv, { columns: true, bom: true, skip_empty_lines: true, relax_column_count: true });
  const deaths = new Map<string, number>();
  let lastYear = 0;
  for (const r of rows) {
    if (r.iso3 !== "SYR" && r.country !== "Syria") continue;
    const start = (r.date_start ?? "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(start)) continue;
    const endRaw = (r.date_end ?? "").slice(0, 7);
    const end = /^\d{4}-\d{2}$/.test(endRaw) && endRaw > start ? endRaw : start;
    lastYear = Math.max(lastYear, Number(r.year) || Number(end.slice(0, 4)));
    const v = num(r.best);
    if (!Number.isFinite(v)) continue;
    const span: string[] = [];
    for (let m = start; m <= end; m = nextMonth(m)) span.push(m);
    for (const m of span) deaths.set(m, (deaths.get(m) ?? 0) + v / span.length);
  }
  if (!lastYear) return { "ucdp-deaths": [] };
  const all = new Map<string, number>();
  for (let m = FROM; m <= `${lastYear}-12`; m = nextMonth(m)) all.set(m, deaths.get(m) ?? 0);
  return { "ucdp-deaths": toPoints(all) };
}

export async function fetchUcdp(): Promise<SeriesMap> {
  return parseUcdp(await hdxCsv("ucdp-data-for-syrian-arab-republic", /conflict_data_syr/));
}
