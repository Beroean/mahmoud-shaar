/** UNHCR Refugee Data Finder API (keyless): Syrians abroad, displaced inside, and returns, by year. */
import { getJson } from "../http";
import { type SeriesMap, num, toPoints } from "../series";

const BASE = "https://api.unhcr.org/population/v1";
type Rows = { items: Record<string, unknown>[] };

/** Totals per year for Syria as country of origin (no `coa_all`, so one row per year). */
export function parseUnhcr(population: Rows, solutions: Rows): SeriesMap {
  const refugees: Record<string, number> = {};
  const idps: Record<string, number> = {};
  const returns: Record<string, number> = {};
  for (const r of population.items) {
    const y = String(r.year);
    if (num(r.refugees) > 0) refugees[y] = num(r.refugees);
    if (num(r.idps) > 0) idps[y] = num(r.idps);
  }
  for (const r of solutions.items) {
    if (num(r.returned_refugees) >= 0) returns[String(r.year)] = num(r.returned_refugees);
  }
  return { refugees: toPoints(refugees), idps: toPoints(idps), returns: toPoints(returns) };
}

export async function fetchUnhcr(): Promise<SeriesMap> {
  const q = "?coo=SYR&yearFrom=2011&limit=100";
  const [pop, sol] = await Promise.all([getJson<Rows>(`${BASE}/population/${q}`), getJson<Rows>(`${BASE}/solutions/${q}`)]);
  return parseUnhcr(pop, sol);
}
