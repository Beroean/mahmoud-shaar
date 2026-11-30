/**
 * The World Bank figures the site already builds (npm run wdi): Syria's country-profile file. No
 * download: if it isn't there, the feed is reported as missing and the page says so.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { INDICATORS } from "../../../src/pages/syria/indicators";
import type { Point } from "../../../src/pages/syria/reading";
import type { SeriesMap } from "../series";

export function fromCountryFile(file: Record<string, [number, number][]>): SeriesMap {
  const out: SeriesMap = {};
  for (const ind of INDICATORS.filter((i) => i.source === "worldbank")) {
    out[ind.id] = (file[ind.id] ?? []).map(([y, v]): Point => [String(y), v]);
  }
  return out;
}

export function readWorldBank(data: string): SeriesMap {
  const path = resolve(data, "country/c/SYR.json");
  if (!existsSync(path)) throw new Error("public/data/country/c/SYR.json is missing: run `npm run wdi` first");
  return fromCountryFile(JSON.parse(readFileSync(path, "utf8")));
}
