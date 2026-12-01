import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { HomeLink, Overline, SiteLayout } from "../../components/SiteLayout";
import { ChevronIcon, GlobeIcon, LayersIcon } from "../../components/icons";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  type ChartOptions,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { type ChartLine, DEFAULT_LINES, MAX_LINES, type TimeSeries, nextSlot } from "./timeSeries";
import { TimeSeriesView } from "./TimeSeriesView";
import { type IndicatorAbout, IndicatorNotes } from "./IndicatorNotes";
import { ExploreIntro } from "./ExploreIntro";
import { markIntroSeen, shouldPlayIntro } from "../../lib/introOnce";
import { useFeedbackDetails } from "../../lib/feedback";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
);

// ─── Types ────────────────────────────────────────────────────────────────────

interface Indicator {
  id: string;
  name: string;
}

// One ranked row, in the shape the chart and table use.
interface WBDataPoint {
  countryiso3code: string;
  country: { id: string; value: string };
  date: string;
  value: number | null;
  indicator: { id: string; value: string };
}

type ViewMode = "bar" | "time" | "table";

/** public/data/<dataset>/meta.json */
interface WdiMeta {
  sourceDate: string;
  builtAt: string;
  indicators: number;
}

// ─── Data ─────────────────────────────────────────────────────────────────────
// Static files built from the World Bank's bulk downloads (tools/wdi/build.ts, refreshed nightly in
// CI), one folder per dataset. The live API at api.worldbank.org often takes 60s+ or fails for
// uncached data requests, so the page never calls it.

interface Dataset {
  /** Folder under /data/ (DATASETS in tools/wdi/build.ts). */
  key: string;
  /** Full name, and the title split over two lines (the second in gold italics). */
  name: string;
  title: [string, string];
  short: string;
  blurb: string;
  /** Shown after "Source: World Bank, <name>". */
  license?: string;
  /** The World Bank's page about an indicator, linked under its notes. */
  docsUrl: (id: string) => string;
}

const DATASETS: Dataset[] = [
  {
    key: "wdi",
    name: "World Development Indicators",
    title: ["World Development", "Indicators"],
    short: "WDI",
    blurb: "Economy, people, health, education, environment and more: the World Bank's main collection of development data.",
    license: "CC BY 4.0",
    docsUrl: (id) => `https://data.worldbank.org/indicator/${encodeURIComponent(id)}`,
  },
  {
    key: "wgi",
    name: "Worldwide Governance Indicators",
    title: ["Worldwide Governance", "Indicators"],
    short: "WGI",
    blurb:
      "Six dimensions of governance (corruption, government effectiveness, political stability, regulatory quality, rule of law, voice and accountability), each as a score from 0 to 100 and an estimate from about -2.5 to 2.5.",
    // The WGI has no page per indicator; its documentation covers all six.
    docsUrl: () => "https://www.worldbank.org/en/publication/worldwide-governance-indicators",
  },
];

/**
 * A link into the explorer can also name an indicator, the view and the countries on the time
 * chart: ?indicator=SP.DYN.LE00.IN&view=time&countries=SYR,EGY (the country profiles link this way).
 */
function initialChoice() {
  const p = new URLSearchParams(location.search);
  const view = p.get("view");
  const codes = (p.get("countries") ?? "").split(",").filter(Boolean).slice(0, MAX_LINES);
  return {
    indicator: p.get("indicator"),
    view: (view === "time" || view === "table" ? view : "bar") as ViewMode,
    lines: codes.length ? codes.map((code, slot) => ({ code, slot })) : null,
  };
}

/** The dataset named by ?dataset=, or the first. */
function initialDataset(): Dataset {
  const key = new URLSearchParams(location.search).get("dataset");
  return DATASETS.find((d) => d.key === key) ?? DATASETS[0];
}

async function getJson<T>(ds: string, path: string): Promise<T> {
  const res = await fetch(`/data/${ds}/${path}`);
  if (!res.ok) throw new Error(`Status ${res.status}`);
  return res.json() as Promise<T>;
}

type CountryRow = { id: string; name: string; agg: boolean };
const countriesPromises = new Map<string, Promise<CountryRow[]>>();
function loadCountries(ds: string): Promise<CountryRow[]> {
  let p = countriesPromises.get(ds);
  if (!p) countriesPromises.set(ds, (p = getJson<CountryRow[]>(ds, "countries.json")));
  return p;
}

/** Display names for every country and aggregate code. */
const fetchCountryNames = async (ds: string) => new Map((await loadCountries(ds)).map((c) => [c.id, c.name]));

/** Every year's value per country/aggregate, for the "over time" chart. */
const fetchTimeSeries = (ds: string, indicatorId: string) =>
  getJson<TimeSeries>(ds, `ts/${encodeURIComponent(indicatorId)}.json`);

/** ISO3 codes of real countries (aggregates such as "World" or "High income" excluded). */
async function fetchCountryCodes(ds: string): Promise<Set<string>> {
  const countries = await loadCountries(ds);
  return new Set(countries.filter((c) => !c.agg).map((c) => c.id));
}

async function fetchIndicators(ds: string): Promise<Indicator[]> {
  return getJson<Indicator[]>(ds, "indicators.json");
}

const fetchMeta = (ds: string) => getJson<WdiMeta>(ds, "meta.json");

/** Most recent value per country/aggregate, sorted descending, and what the indicator measures. */
async function fetchIndicatorData(
  ds: string,
  indicatorId: string,
): Promise<{ points: WBDataPoint[]; info: IndicatorAbout }> {
  const [doc, countries] = await Promise.all([
    getJson<{ id: string; name: string; rows: [string, number, number][] } & Partial<IndicatorAbout>>(
      ds,
      `ind/${encodeURIComponent(indicatorId)}.json`,
    ),
    loadCountries(ds),
  ]);
  const names = new Map(countries.map((c) => [c.id, c.name]));
  const points = doc.rows.map(([code, value, year]) => ({
    countryiso3code: code,
    country: { id: code, value: names.get(code) ?? code },
    date: String(year),
    value,
    indicator: { id: doc.id, value: doc.name },
  }));
  const info = { unit: doc.unit ?? "", def: doc.def ?? "", source: doc.source ?? "", about: doc.about ?? [] };
  return { points, info };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Spinner() {
  return (
    <div className="flex flex-col items-center gap-4 py-24">
      <div className="w-8 h-8 border-2 border-gold/30 border-t-gold rounded-full animate-spin" />
      <span className="text-xs tracking-widest uppercase text-paper/30">
        Fetching data…
      </span>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

/**
 * The page. Switching dataset remounts the explorer, so every choice (indicator, view, countries)
 * starts fresh for the new dataset. The choice is kept in the URL (?dataset=) for sharing.
 */
export default function DataExplorer() {
  const [dataset, setDataset] = useState(initialDataset);
  const choose = (key: string) => {
    const next = DATASETS.find((d) => d.key === key);
    if (!next) return;
    const url = new URL(location.href);
    if (next === DATASETS[0]) url.searchParams.delete("dataset");
    else url.searchParams.set("dataset", next.key);
    // A linked indicator belongs to the dataset the page opened on.
    for (const k of ["indicator", "view", "countries"]) url.searchParams.delete(k);
    history.replaceState(null, "", url);
    setDataset(next);
  };
  // The opening scene plays over the page (once per session), not again on a dataset switch.
  // A link to one indicator (from a country profile) goes straight to it.
  const [intro, setIntro] = useState(() => !initialChoice().indicator && shouldPlayIntro(INTRO_KEY, "intro"));
  const closeIntro = useCallback(() => setIntro(false), []);
  useEffect(() => {
    if (intro) markIntroSeen(INTRO_KEY);
  }, [intro]);
  return (
    <>
      <Explorer key={dataset.key} dataset={dataset} onDataset={choose} />
      {intro && <ExploreIntro onDone={closeIntro} />}
    </>
  );
}

const INTRO_KEY = "explore:intro";

function Explorer({ dataset, onDataset }: { dataset: Dataset; onDataset: (key: string) => void }) {
  const ds = dataset.key;
  const [indicators, setIndicators] = useState<Indicator[]>([]);
  const [loadingIndicators, setLoadingIndicators] = useState(true);
  const [search, setSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedIndicator, setSelectedIndicator] = useState<Indicator | null>(
    null,
  );
  const [rawData, setRawData] = useState<WBDataPoint[]>([]);
  const [info, setInfo] = useState<IndicatorAbout | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What the link asked for; used once, for the dataset the page opened on.
  const [linked] = useState(initialChoice);
  const [viewMode, setViewMode] = useState<ViewMode>(linked.view);
  const [topN, setTopN] = useState(30);
  const [sortAsc, setSortAsc] = useState(false);
  const [countriesOnly, setCountriesOnly] = useState(true);
  const [countryCodes, setCountryCodes] = useState<Set<string>>(new Set());
  const [meta, setMeta] = useState<WdiMeta | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  /** Time series of the selected indicator (loaded on first use of the "over time" view). */
  const [ts, setTs] = useState<{ id: string; data: TimeSeries } | null>(null);
  const [tsError, setTsError] = useState<string | null>(null);
  /** Countries on the time chart; null until the user changes them (then the top of the ranking). */
  const [picked, setPicked] = useState<ChartLine[] | null>(linked.lines);
  const dropdownRef = useRef<HTMLDivElement>(null);
  useFeedbackDetails({
    Dataset: dataset.name,
    Indicator: selectedIndicator ? `${selectedIndicator.name} (${selectedIndicator.id})` : "none chosen yet",
    View: { bar: "ranking", time: "over time", table: "table" }[viewMode],
  });

  // Load indicator list on mount
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await fetchIndicators(ds);
        if (!cancelled) {
          setIndicators(data);
          const wanted = data.find((i) => i.id === linked.indicator);
          if (wanted) setSelectedIndicator(wanted);
        }
      } catch (e) {
        if (!cancelled)
          setError("Failed to load indicators. " + (e as Error).message);
      } finally {
        if (!cancelled) setLoadingIndicators(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [ds, linked]);

  // Fetch real country codes and the data date once on mount
  useEffect(() => {
    fetchCountryCodes(ds)
      .then(setCountryCodes)
      .catch(() => {});
    fetchMeta(ds)
      .then(setMeta)
      .catch(() => {});
    fetchCountryNames(ds)
      .then(setNames)
      .catch(() => {});
  }, [ds]);

  // Load the time series when the "over time" view is open for an indicator not loaded yet.
  const tsId = viewMode === "time" ? selectedIndicator?.id : undefined;
  const tsLoaded = ts?.id === tsId;
  useEffect(() => {
    if (!tsId || tsLoaded) return;
    let cancelled = false;
    async function load(id: string) {
      try {
        setTsError(null);
        const data = await fetchTimeSeries(ds, id);
        if (!cancelled) setTs({ id, data });
      } catch (e) {
        if (!cancelled) setTsError("Failed to fetch the time series. " + (e as Error).message);
      }
    }
    load(tsId);
    return () => {
      cancelled = true;
    };
  }, [ds, tsId, tsLoaded]);

  // Close dropdown on outside click — use pointerdown so it doesn't race with
  // the item's onClick (which fires on pointerup/click, after this handler)
  useEffect(() => {
    const handler = (e: PointerEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("pointerdown", handler);
    return () => document.removeEventListener("pointerdown", handler);
  }, []);

  // Fetch data when indicator changes
  useEffect(() => {
    if (!selectedIndicator) return;
    let cancelled = false;
    async function load() {
      try {
        setRawData([]);
        setInfo(null);
        setError(null);
        setLoadingData(true);
        const { points, info } = await fetchIndicatorData(ds, selectedIndicator!.id);
        if (!cancelled) {
          setRawData(points);
          setInfo(info);
        }
      } catch (e) {
        if (!cancelled)
          setError("Failed to fetch data. " + (e as Error).message);
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [ds, selectedIndicator]);

  const filtered = useMemo(
    () =>
      indicators.filter(
        (i) =>
          i.name.toLowerCase().includes(search.toLowerCase()) ||
          i.id.toLowerCase().includes(search.toLowerCase()),
      ),
    [indicators, search],
  );

  const chartData = useMemo(() => {
    const filtered =
      countriesOnly && countryCodes.size > 0
        ? rawData.filter((d) => countryCodes.has(d.countryiso3code))
        : rawData;
    const sorted = sortAsc ? [...filtered].reverse() : filtered;
    return sorted.slice(0, topN);
  }, [rawData, topN, sortAsc, countriesOnly, countryCodes]);
  const indicatorLabel =
    rawData[0]?.indicator?.value || selectedIndicator?.name || "";
  const latestYear = rawData[0]?.date ?? "";

  const chartJsData = useMemo(
    () => ({
      labels: chartData.map((d) => d.country.value),
      datasets: [
        {
          label: indicatorLabel,
          data: chartData.map((d) => d.value ?? 0),
          backgroundColor: chartData.map((_, i) => {
            const opacity = 0.9 - (i / chartData.length) * 0.45;
            return `rgba(201, 169, 110, ${opacity})`;
          }),
          borderColor: "rgba(201, 169, 110, 0.15)",
          borderWidth: 1,
          borderRadius: 2,
        },
      ],
    }),
    [chartData, indicatorLabel],
  );

  const chartOptions: ChartOptions<"bar"> = useMemo(
    () => ({
      indexAxis: "y" as const,
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#111",
          borderColor: "rgba(201,169,110,0.3)",
          borderWidth: 1,
          titleColor: "#c9a96e",
          bodyColor: "#e8e4dc",
          titleFont: { family: "'IBM Plex Mono', monospace", size: 11 },
          bodyFont: { family: "'IBM Plex Mono', monospace", size: 12 },
          padding: 12,
          callbacks: {
            label: (item) => {
              const val = item.raw as number;
              return `  ${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { color: "rgba(232,228,220,0.06)" },
          ticks: {
            color: "rgba(232,228,220,0.4)",
            font: { family: "'IBM Plex Mono', monospace", size: 10 },
          },
          border: { color: "rgba(232,228,220,0.1)" },
        },
        y: {
          grid: { display: false },
          ticks: {
            color: "rgba(232,228,220,0.7)",
            font: { family: "'IBM Plex Mono', monospace", size: 11 },
          },
          border: { color: "rgba(232,228,220,0.1)" },
        },
      },
    }),
    [],
  );

  const chartHeight = Math.max(400, chartData.length * 28);

  // Time chart: the user's countries, or by default the top of the current ranking (with its sort
  // and countries filter), each keeping its colour slot.
  const tsData = ts && ts.id === selectedIndicator?.id ? ts.data : null;
  const allowed = (code: string) => !countriesOnly || countryCodes.size === 0 || countryCodes.has(code);
  const lines: ChartLine[] = useMemo(() => {
    if (picked) return picked;
    if (!tsData) return [];
    return chartData
      .filter((d) => tsData.series[d.countryiso3code])
      .slice(0, DEFAULT_LINES)
      .map((d, slot) => ({ code: d.countryiso3code, slot }));
  }, [picked, tsData, chartData]);
  const choices = useMemo(() => {
    if (!tsData) return [];
    const on = new Set(lines.map((l) => l.code));
    return Object.keys(tsData.series).filter((c) => !on.has(c) && allowed(c));
    // allowed() depends only on countriesOnly and countryCodes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tsData, lines, countriesOnly, countryCodes]);
  const addLine = (code: string) => {
    if (lines.length >= MAX_LINES) return;
    setPicked([...lines, { code, slot: nextSlot(lines) }]);
  };
  const removeLine = (code: string) => setPicked(lines.filter((l) => l.code !== code));

  return (
    <SiteLayout
      headerStart={<HomeLink />}
      headerEnd={
        <span className="text-xs tracking-[0.3em] uppercase text-paper/20">
          World Bank · Data Explorer
        </span>
      }
    >
      <main className="relative z-10 mx-auto max-w-6xl px-6 sm:px-8 pt-16 pb-24 text-center">
        {/* Page title */}
        <div className="mb-6">
          <Overline center>Data Explorer</Overline>
        </div>
        <h1 className="font-serif text-[clamp(2rem,5vw,4rem)] leading-[1.1] mb-3">
          {dataset.title[0]}
          <br />
          <span className="italic text-gold">{dataset.title[1]}</span>
        </h1>
        <p className="text-sm text-paper/40 mb-12 max-w-lg mx-auto leading-relaxed">
          Pick a World Bank dataset and one of its indicators to compare
          countries on their most recent values, or follow them over the years.
          <br />
          Interested in one country?{" "}
          <a href="/country/" className="text-gold/70 hover:text-gold underline">
            Open its profile
          </a>
        </p>

        {/* ── Dataset Selector ───────────────────────────────────────────── */}
        <div className="mb-6 max-w-2xl mx-auto text-left">
          <label
            htmlFor="dataset"
            className="block text-xs tracking-widest uppercase text-paper/40 mb-3"
          >
            Dataset
          </label>
          <div className="relative">
            <select
              id="dataset"
              value={ds}
              onChange={(e) => onDataset(e.target.value)}
              className="w-full appearance-none border border-paper/20 hover:border-gold/50 transition-colors duration-200 cursor-pointer bg-ink-1 px-4 py-3 pr-12 text-sm text-paper outline-none"
            >
              {DATASETS.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.name} ({d.short})
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-paper/40">
              <ChevronIcon className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-xs text-paper/30 leading-relaxed">{dataset.blurb}</p>
        </div>

        {/* ── Indicator Selector ─────────────────────────────────────────── */}
        <div className="mb-10 max-w-2xl mx-auto text-left" ref={dropdownRef}>
          <label className="block text-xs tracking-widest uppercase text-paper/40 mb-3">
            Select Indicator
          </label>

          {loadingIndicators ? (
            <div className="flex items-center gap-3 border border-paper/10 px-4 py-3 bg-ink-1">
              <div className="w-4 h-4 border border-gold/40 border-t-gold rounded-full animate-spin" />
              <span className="text-xs text-paper/30 tracking-widest">
                Loading
                {indicators.length > 0
                  ? ` ${indicators.length.toLocaleString()}`
                  : ""}{" "}
                indicators…
              </span>
            </div>
          ) : (
            <div className="relative">
              <div
                className="flex items-center border border-paper/20 hover:border-gold/50 transition-colors duration-200 cursor-pointer bg-ink-1"
                // A click in the search box only opens the list. Its focus event has already
                // opened it on the first click, so toggling here would close it straight away.
                onClick={(e) => {
                  if (e.target instanceof HTMLInputElement) setDropdownOpen(true);
                  else setDropdownOpen((o) => !o);
                }}
              >
                <input
                  type="text"
                  className="flex-1 bg-transparent px-4 py-3 text-sm text-paper placeholder-paper/20 outline-none"
                  placeholder={
                    selectedIndicator
                      ? selectedIndicator.name
                      : "Search indicators…"
                  }
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setDropdownOpen(true);
                  }}
                  onFocus={() => setDropdownOpen(true)}
                />
                <span className="px-4 text-paper/40 select-none">
                  <ChevronIcon className={`w-4 h-4 transition-transform duration-200 ${dropdownOpen ? "rotate-180" : ""}`} />
                </span>
              </div>

              {dropdownOpen && (
                <div className="absolute z-50 w-full border border-paper/10 border-t-0 bg-ink-1 max-h-72 overflow-y-auto shadow-2xl">
                  {filtered.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-paper/30">
                      No results for "{search}"
                    </div>
                  ) : (
                    filtered.slice(0, 200).map((ind) => (
                      <div
                        key={ind.id}
                        className={`px-4 py-3 text-xs cursor-pointer border-b border-paper/5 transition-colors duration-150 ${
                          selectedIndicator?.id === ind.id
                            ? "bg-gold/10 text-gold"
                            : "text-paper/70 hover:bg-paper/5 hover:text-paper"
                        }`}
                        onClick={() => {
                          setSelectedIndicator(ind);
                          setPicked(null);
                          setSearch("");
                          setDropdownOpen(false);
                          setTopN(30);
                        }}
                      >
                        <span className="text-gold/50 mr-3">{ind.id}</span>
                        <span className="text-paper/60">{ind.name}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Error ──────────────────────────────────────────────────────── */}
        {error && (
          <div className="border border-red-800/50 bg-red-900/10 px-6 py-4 text-sm text-red-400 max-w-2xl mx-auto mb-8">
            {error}
          </div>
        )}

        {/* ── Loading spinner ────────────────────────────────────────────── */}
        {loadingData && <Spinner />}

        {/* ── Chart / Table ──────────────────────────────────────────────── */}
        {!loadingData && chartData.length > 0 && (
          <div className="animate-fade-in">
            <div className="flex flex-col items-center gap-4 mb-5">
              <div>
                <h2 className="font-serif text-xl text-paper mb-1">
                  {indicatorLabel}
                </h2>
                {viewMode === "time" ? (
                  <p className="text-xs text-paper/30 tracking-wider">
                    Every year
                    {tsData && (
                      <>
                        {" "}
                        (<span className="text-gold">{tsData.from}–{tsData.to}</span>)
                      </>
                    )}{" "}
                    · up to {MAX_LINES} countries · {selectedIndicator?.id}
                  </p>
                ) : (
                  <p className="text-xs text-paper/30 tracking-wider">
                    {countriesOnly && countryCodes.size > 0
                      ? rawData.filter((d) => countryCodes.has(d.countryiso3code))
                          .length
                      : rawData.length}{" "}
                    {countriesOnly ? "countries" : "entries"} · Most recent value
                    (<span className="text-gold">{latestYear}</span>) ·{" "}
                    {selectedIndicator?.id}
                  </p>
                )}
              </div>
            </div>

            {info && selectedIndicator && (
              <IndicatorNotes
                key={selectedIndicator.id}
                info={info}
                docsUrl={dataset.docsUrl(selectedIndicator.id)}
              />
            )}

            <div className="flex flex-col items-center gap-4 mb-6">
              <div className="flex items-center justify-center gap-3 flex-wrap">
                {viewMode !== "time" && (
                  <>
                    <div className="flex items-center gap-2 border border-paper/10 px-3 py-2">
                      <span className="text-xs text-paper/30 tracking-widest uppercase">
                        Top
                      </span>
                      {[20, 30, 50, 100].map((n) => (
                        <button
                          key={n}
                          onClick={() => setTopN(n)}
                          className={`text-xs px-2 py-1 transition-colors duration-150 ${
                            topN === n
                              ? "bg-gold text-ink"
                              : "text-paper/40 hover:text-paper"
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
    
                    <button
                      onClick={() => setSortAsc((a) => !a)}
                      className="flex items-center gap-2 border border-paper/10 px-3 py-2 text-xs text-paper/40 hover:text-paper hover:border-paper/30 transition-colors duration-150 tracking-widest uppercase"
                    >
                      {sortAsc ? "↑ Asc" : "↓ Desc"}
                    </button>
                  </>
                )}

                <button
                  onClick={() => setCountriesOnly((v) => !v)}
                  className={`flex items-center gap-2 border px-3 py-2 text-xs tracking-widest uppercase transition-colors duration-150 ${
                    countriesOnly
                      ? "border-gold/50 text-gold bg-gold/5"
                      : "border-paper/10 text-paper/40 hover:text-paper hover:border-paper/30"
                  }`}
                >
                  {countriesOnly ? (
                    <>
                      <GlobeIcon className="w-4 h-4" /> Countries
                    </>
                  ) : (
                    <>
                      <LayersIcon className="w-4 h-4" /> All Entries
                    </>
                  )}
                </button>

                <div className="flex border border-paper/10">
                  <button
                    onClick={() => setViewMode("bar")}
                    className={`text-xs px-4 py-2 tracking-widest uppercase transition-colors duration-150 ${
                      viewMode === "bar"
                        ? "bg-gold/10 text-gold"
                        : "text-paper/30 hover:text-paper"
                    }`}
                  >
                    Chart
                  </button>
                  <button
                    onClick={() => setViewMode("time")}
                    className={`text-xs px-4 py-2 tracking-widest uppercase transition-colors duration-150 border-l border-paper/10 ${
                      viewMode === "time"
                        ? "bg-gold/10 text-gold"
                        : "text-paper/30 hover:text-paper"
                    }`}
                  >
                    Over time
                  </button>
                  <button
                    onClick={() => setViewMode("table")}
                    className={`text-xs px-4 py-2 tracking-widest uppercase transition-colors duration-150 border-l border-paper/10 ${
                      viewMode === "table"
                        ? "bg-gold/10 text-gold"
                        : "text-paper/30 hover:text-paper"
                    }`}
                  >
                    Table
                  </button>
                </div>
              </div>
            </div>

            {viewMode === "bar" && (
              <div
                className="border border-paper/10 bg-ink-1 p-6"
                style={{ height: `${chartHeight}px` }}
              >
                <Bar data={chartJsData} options={chartOptions} />
              </div>
            )}

            {viewMode === "time" &&
              (tsError ? (
                <div className="border border-red-800/50 bg-red-900/10 px-6 py-4 text-sm text-red-400">{tsError}</div>
              ) : tsData ? (
                <TimeSeriesView
                  ts={tsData}
                  lines={lines}
                  names={names}
                  choices={choices}
                  onAdd={addLine}
                  onRemove={removeLine}
                />
              ) : (
                <Spinner />
              ))}

            {viewMode === "table" && (
              <div className="border border-paper/10 overflow-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-paper/10 bg-ink-1">
                      <th className="text-left px-5 py-3 text-paper/30 tracking-widest uppercase font-normal w-8">
                        #
                      </th>
                      <th className="text-left px-5 py-3 text-paper/30 tracking-widest uppercase font-normal">
                        Country
                      </th>
                      <th className="text-left px-5 py-3 text-paper/30 tracking-widest uppercase font-normal">
                        ISO3
                      </th>
                      <th className="text-right px-5 py-3 text-paper/30 tracking-widest uppercase font-normal">
                        Value
                      </th>
                      <th className="text-right px-5 py-3 text-paper/30 tracking-widest uppercase font-normal">
                        Year
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {chartData.map((d, i) => (
                      <tr
                        key={d.countryiso3code}
                        className="border-b border-paper/5 hover:bg-paper/[0.02] transition-colors"
                      >
                        <td className="px-5 py-3 text-paper/20">{i + 1}</td>
                        <td className="px-5 py-3 text-paper/80">
                          {countryCodes.has(d.countryiso3code) ? (
                            <a
                              href={`/country/?c=${d.countryiso3code}`}
                              title={`${d.country.value}: country profile`}
                              className="hover:text-gold underline decoration-paper/20 underline-offset-4"
                            >
                              {d.country.value}
                            </a>
                          ) : (
                            d.country.value
                          )}
                        </td>
                        <td className="px-5 py-3 text-gold">
                          {d.countryiso3code}
                        </td>
                        <td className="px-5 py-3 text-right text-paper/80 tabular-nums">
                          {(d.value ?? 0).toLocaleString(undefined, {
                            maximumFractionDigits: 3,
                          })}
                        </td>
                        <td className="px-5 py-3 text-right text-paper/30">
                          {d.date}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <p className="text-xs text-paper/20 mt-4">
              Source: World Bank, {dataset.name}
              {dataset.license && ` (${dataset.license})`}
              {meta &&
                ` · data as of ${new Date(meta.sourceDate).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}`}
            </p>
          </div>
        )}

        {/* Empty state */}
        {!loadingData && !loadingIndicators && !selectedIndicator && !error && (
          <div className="border border-paper/5 bg-ink-1 px-10 py-16 text-center max-w-lg mx-auto">
            <div className="font-serif text-2xl text-paper/20 mb-3 italic">
              Pick an indicator above
            </div>
            <p className="text-xs text-paper/20 leading-relaxed">
              Choose from {indicators.length.toLocaleString()} indicators in the
              World Bank {dataset.name} dataset.
            </p>
          </div>
        )}
      </main>
    </SiteLayout>
  );
}
