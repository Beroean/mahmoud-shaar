/**
 * HDX HAPI's standard tables for Syria, downloaded as CSV from the HDX dataset hdx-hapi-syr (the
 * HAPI API itself turns automated clients away). ACLED's conflict events, OCHA's appeal funding and
 * humanitarian needs.
 */
import { parse } from "csv-parse/sync";
import { hdxCsv } from "../http";
import { type SeriesMap, num, toPoints } from "../series";

type Row = Record<string, string>;
const rows = (csv: string): Row[] => parse(csv, { columns: true, bom: true, skip_empty_lines: true, relax_column_count: true });

/**
 * Monthly national totals of ACLED events and deaths, summed over the districts (the table is by
 * district only). Civilian-targeting deaths are a subset of political-violence deaths.
 */
export function parseConflict(csv: string): SeriesMap {
  const deaths = new Map<string, number>();
  const civilians = new Map<string, number>();
  const events = new Map<string, number>();
  const demos = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + (Number.isFinite(v) ? v : 0));
  for (const r of rows(csv)) {
    if (r.location_code !== "SYR") continue;
    const month = (r.reference_period_start ?? "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    if (r.event_type === "political_violence") {
      add(deaths, month, num(r.fatalities));
      add(events, month, num(r.events));
    } else if (r.event_type === "civilian_targeting") {
      add(civilians, month, num(r.fatalities));
    } else if (r.event_type === "demonstration") {
      add(demos, month, num(r.events));
    }
  }
  return {
    "conflict-deaths": toPoints(deaths),
    "civilian-deaths": toPoints(civilians),
    "conflict-events": toPoints(events),
    demonstrations: toPoints(demos),
  };
}

/** The main UN appeal each year (response plan or flash appeal; the largest if there are several). */
export function parseFunding(csv: string): SeriesMap {
  const best = new Map<string, { req: number; pct: number }>();
  for (const r of rows(csv)) {
    if (r.location_code !== "SYR") continue;
    if (!/plan|appeal/i.test(r.appeal_type ?? "")) continue;
    const req = num(r.requirements_usd);
    const got = num(r.funding_usd);
    if (!(req > 0) || !Number.isFinite(got)) continue;
    const year = (r.reference_period_start ?? "").slice(0, 4);
    const cur = best.get(year);
    if (!cur || req > cur.req) best.set(year, { req, pct: (got / req) * 100 });
  }
  return { "appeal-funded": toPoints(new Map([...best].map(([y, v]) => [y, v.pct]))) };
}

/** People in need, all sectors, the whole country, each year there is a needs overview. */
export function parseNeeds(csv: string): SeriesMap {
  const pin = new Map<string, number>();
  for (const r of rows(csv)) {
    if (r.location_code !== "SYR" || r.admin_level !== "0") continue;
    if (r.sector_code !== "Intersectoral" || r.population_status !== "INN") continue;
    if (r.category && r.category !== "total") continue;
    const v = num(r.population);
    if (v > 0) pin.set((r.reference_period_start ?? "").slice(0, 4), v);
  }
  return { "people-in-need": toPoints(pin) };
}

export async function fetchHapi(): Promise<SeriesMap> {
  const ds = "hdx-hapi-syr";
  const [conflict, funding, needs] = await Promise.all([
    hdxCsv(ds, /conflict_event/),
    hdxCsv(ds, /_funding_/),
    hdxCsv(ds, /humanitarian_needs/),
  ]);
  return { ...parseConflict(conflict), ...parseFunding(funding), ...parseNeeds(needs) };
}
