/**
 * Builds the Syria Recovery Tracker's data (src/pages/syria) from its feeds, so the page never
 * calls them at runtime. Unlike the World Bank build, a failing feed never stops the build: its last
 * good figures (kept in .cache/syria/) are used and marked stale, and the page says so. Only a
 * malformed content/syria/curated.yaml fails it.
 *
 *   npm run syria               every feed (run `npm run wdi` first, for the World Bank figures)
 *   npm run syria -- --only wfp one feed; the others come from the cache
 *
 * Keys come from env: COMTRADE_KEY, CF_RADAR_TOKEN (locally from .env.local, in CI from secrets).
 * A feed without its key is "not configured" and falls back to the cache like a failed one.
 *
 * Output (gitignored), public/data/syria/data.json: see src/pages/syria/data.ts.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { FeedStatus, SyriaData } from "../../src/pages/syria/data";
import { type FeedKey, INDICATORS } from "../../src/pages/syria/indicators";
import { loadCurated } from "./curated";
import { scrub } from "./http";
import { type SeriesMap, overlay } from "./series";
import { fetchComtrade } from "./sources/comtrade";
import { fetchDtm } from "./sources/dtm";
import { fetchHapi } from "./sources/hapi";
import { fetchOwid } from "./sources/owid";
import { fetchRadar } from "./sources/radar";
import { fetchRsf } from "./sources/rsf";
import { fetchTi } from "./sources/ti";
import { fetchUcdp } from "./sources/ucdp";
import { fetchUnhcr } from "./sources/unhcr";
import { readWorldBank } from "./sources/worldbank";
import { fetchWfp } from "./sources/wfp";

const ROOT = resolve(import.meta.dirname, "../..");
const DATA = resolve(ROOT, "public/data");
const CACHE = resolve(ROOT, ".cache/syria");
const CURATED = resolve(ROOT, "content/syria/curated.yaml");

type Env = Record<string, string | undefined>;
/** A feed: how to get its series, and the env var it needs, if any. */
interface Feed {
  key: Exclude<FeedKey, "curated">;
  needs?: string;
  get: (env: Env) => Promise<SeriesMap>;
}

export const FEEDS: Feed[] = [
  { key: "unhcr", get: () => fetchUnhcr() },
  { key: "hapi", get: () => fetchHapi() },
  { key: "ucdp", get: () => fetchUcdp() },
  { key: "wfp", get: () => fetchWfp() },
  { key: "dtm", get: () => fetchDtm() },
  { key: "comtrade", needs: "COMTRADE_KEY", get: (env) => fetchComtrade(env.COMTRADE_KEY!) },
  { key: "radar", needs: "CF_RADAR_TOKEN", get: (env) => fetchRadar(env.CF_RADAR_TOKEN!) },
  { key: "owid", get: () => fetchOwid() },
  // After owid: where both have a year, the publisher's own figure wins.
  { key: "ti", get: () => fetchTi() },
  { key: "rsf", get: () => fetchRsf() },
  { key: "worldbank", get: async () => readWorldBank(DATA) },
];

interface Cached {
  fetchedAt: string;
  series: SeriesMap;
}

function readCache(key: string): Cached | null {
  const path = resolve(CACHE, `${key}.json`);
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Cached) : null;
}

/** A feed's series is only kept if it has figures for at least one of the feed's indicators. */
function hasFigures(series: SeriesMap) {
  return Object.values(series).some((pts) => pts.length > 0);
}

export async function runFeed(feed: Feed, env: Env, now: Date): Promise<{ status: FeedStatus; series: SeriesMap }> {
  const configured = !feed.needs || !!env[feed.needs];
  let error: string | undefined;
  if (configured) {
    try {
      const series = await feed.get(env);
      if (!hasFigures(series)) throw new Error("the download had no figures for Syria");
      const fetchedAt = now.toISOString();
      if (feed.key !== "worldbank") writeFileSync(resolve(CACHE, `${feed.key}.json`), JSON.stringify({ fetchedAt, series }));
      return { status: { configured, ok: true, fetchedAt, stale: false }, series };
    } catch (e) {
      error = scrub((e as Error).message, env);
    }
  } else {
    error = `${feed.needs} is not set`;
  }
  const cached = readCache(feed.key);
  return {
    status: { configured, ok: false, fetchedAt: cached?.fetchedAt ?? null, stale: !!cached, error },
    series: cached?.series ?? {},
  };
}

export async function build({ env = process.env as Env, only = null as string | null, now = new Date() } = {}) {
  mkdirSync(CACHE, { recursive: true });
  const curated = loadCurated(CURATED, now);
  for (const w of curated.warnings) console.warn(`warning: curated.yaml ${w}`);
  if (curated.errors.length) throw new Error(`content/syria/curated.yaml:\n  ${curated.errors.join("\n  ")}`);

  const feeds = {} as SyriaData["feeds"];
  const series: SyriaData["series"] = {};
  for (const feed of FEEDS) {
    const skip = only && only !== feed.key && feed.key !== "worldbank";
    const run = skip
      ? { status: { configured: true, ok: false, fetchedAt: readCache(feed.key)?.fetchedAt ?? null, stale: true, error: "not fetched in this build (--only)" }, series: readCache(feed.key)?.series ?? {} }
      : await runFeed(feed, env, now);
    feeds[feed.key] = run.status;
    // A later feed's figure wins on a date two feeds share (TI's own CPI over Our World in Data's).
    for (const [id, pts] of Object.entries(run.series)) series[id] = overlay(series[id] ?? [], pts);
    const n = Object.values(run.series).reduce((s, p) => s + p.length, 0);
    console.log(`${feed.key.padEnd(10)} ${run.status.ok ? "ok   " : run.status.stale ? "STALE" : "FAIL "} ${n} figures${run.status.error ? `  (${run.status.error})` : ""}`);
  }
  feeds.curated = { configured: true, ok: true, fetchedAt: now.toISOString(), stale: false };
  // Hand-entered figures go on top of any earlier years a feed has for the same index.
  for (const [id, pts] of Object.entries(curated.series)) series[id] = overlay(series[id] ?? [], pts);

  const missing = INDICATORS.filter((i) => !series[i.id]?.length).map((i) => i.id);
  if (missing.length) console.warn(`warning: no figures for ${missing.join(", ")}`);

  // Only what the page uses goes out.
  const out: SyriaData = {
    builtAt: now.toISOString(),
    feeds,
    series: Object.fromEntries(INDICATORS.map((i) => [i.id, series[i.id] ?? []])),
    notes: curated.notes,
    events: curated.events,
  };
  mkdirSync(resolve(DATA, "syria"), { recursive: true });
  writeFileSync(resolve(DATA, "syria/data.json"), JSON.stringify(out));
  console.log(`wrote public/data/syria/data.json: ${INDICATORS.length - missing.length} of ${INDICATORS.length} measures, ${curated.events.length} events`);
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv;
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
  if (only && !FEEDS.some((f) => f.key === only)) {
    console.error(`unknown feed ${only}; known: ${FEEDS.map((f) => f.key).join(", ")}`);
    process.exit(1);
  }
  build({ only }).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
