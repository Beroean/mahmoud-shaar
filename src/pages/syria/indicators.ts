/**
 * The Syria Recovery Tracker's measures (SyriaTracker.tsx): what it shows, where each figure comes
 * from, and the fixed rule by which it is read as better or worse since the fall of the Assad
 * government on 8 December 2024. Like the country profile's basket.ts, this file is the page's
 * whole opinion, and every part of it is printed beside the measure it applies to. The figures are
 * built nightly by tools/syria/build.ts.
 */

import { LOCALE, type Lang } from "./i18n";

/**
 * The fall of the Assad government, now marked in Syria as Liberation Day: the line between
 * "before" and "since".
 */
export const FALL = "2024-12-08";

export type Reading = "higher" | "lower" | "context";
export type FlatRule = { points: number } | { percent: number };
/**
 * How often figures come. Yearly figures are dated "YYYY", monthly "YYYY-MM", weekly "YYYY-MM-DD"
 * (the week's first day).
 */
export type Freq = "year" | "month" | "week";

export const THEMES = [
  { key: "displacement", name: "Displacement and return" },
  { key: "security", name: "Violence" },
  { key: "economy", name: "Prices, wages and trade" },
  { key: "aid", name: "Humanitarian needs and aid" },
  { key: "governance", name: "Governance and freedoms" },
  { key: "connectivity", name: "Connectivity" },
] as const;
export type ThemeKey = (typeof THEMES)[number]["key"];

/** Who publishes the figures. `feed` is the download the build gets them from (meta.json status). */
export const SOURCES = {
  unhcr: { name: "UNHCR Refugee Data Finder", url: "https://www.unhcr.org/refugee-statistics/", licence: "CC BY 4.0", feed: "unhcr" },
  acled: { name: "ACLED, via HDX HAPI", url: "https://data.humdata.org/dataset/hdx-hapi-syr", licence: "ACLED terms of use (aggregates only)", feed: "hapi" },
  ucdp: { name: "UCDP Georeferenced Event Dataset, via HDX", url: "https://data.humdata.org/dataset/ucdp-data-for-syrian-arab-republic", licence: "CC BY 4.0", feed: "ucdp" },
  ocha: { name: "OCHA (FTS and the humanitarian plans), via HDX HAPI", url: "https://data.humdata.org/dataset/hdx-hapi-syr", licence: "CC BY 4.0", feed: "hapi" },
  wfp: { name: "WFP market monitoring, via HDX", url: "https://data.humdata.org/dataset/wfp-food-prices-for-syrian-arab-republic", licence: "CC BY-IGO", feed: "wfp" },
  dtm: { name: "IOM Displacement Tracking Matrix, via HDX", url: "https://data.humdata.org/dataset/syr-iom-dtm-from-api", licence: "IOM terms of use", feed: "dtm" },
  comtrade: { name: "UN Comtrade (Türkiye's customs figures)", url: "https://comtradeplus.un.org/", licence: "UN Comtrade terms of use", feed: "comtrade" },
  radar: { name: "Cloudflare Radar", url: "https://radar.cloudflare.com/sy", licence: "CC BY-NC 4.0", feed: "radar" },
  vdem: { name: "V-Dem Institute, via Our World in Data", url: "https://ourworldindata.org/democracy", licence: "CC BY 4.0", feed: "owid" },
  fh: { name: "Freedom House, via Our World in Data", url: "https://freedomhouse.org/report/freedom-world", licence: "CC BY 4.0", feed: "owid" },
  rsf: { name: "Reporters Without Borders (RSF)", url: "https://rsf.org/en/index", licence: "RSF terms of use", feed: "rsf" },
  ti: { name: "Transparency International", url: "https://www.transparency.org/en/cpi", licence: "CC BY-ND 4.0", feed: "ti" },
  owid: { name: "Our World in Data (earlier editions)", url: "https://ourworldindata.org/", licence: "CC BY 4.0", feed: "owid" },
  worldbank: { name: "World Bank (WDI and WGI)", url: "https://data.worldbank.org/country/syrian-arab-republic", licence: "CC BY 4.0", feed: "worldbank" },
  curated: { name: "Published reports, entered by hand", url: "", licence: "Each figure links to its publisher", feed: "curated" },
} as const;
export type SourceKey = keyof typeof SOURCES;
export type FeedKey = (typeof SOURCES)[SourceKey]["feed"];

export interface Indicator {
  id: string;
  theme: ThemeKey;
  label: string;
  /** The unit in words. */
  unit: string;
  source: SourceKey;
  /** Where earlier years come from, when the latest are entered by hand. */
  history?: SourceKey;
  freq: Freq;
  reading: Reading;
  /** Why it is read this way (or not read). */
  basis: string;
  flat: FlatRule;
  /**
   * Yearly figures: the last year counted as "before". Default 2024, the year of the fall (it fell
   * in December, so a 2024 figure describes the year under Assad). Flows over a year, such as
   * returns, use 2023, since December 2024 alone carries part of the change.
   */
  lastYearBefore?: number;
  /** Yearly flows: leave the current, unfinished year out of the reading (it still shows in the chart). */
  completeYearsOnly?: boolean;
  /** No figure before the fall exists: compare with the first figure instead, and say so. */
  sinceFirst?: boolean;
  /** Caveats shown with the measure. */
  note?: string;
  prefix?: string;
  suffix?: string;
  digits: number;
  compact?: boolean;
}

const FIVE_PERCENT: FlatRule = { percent: 5 };
const TEN_PERCENT: FlatRule = { percent: 10 };

const wgi = (code: string, label: string): Indicator => ({
  id: `GOV_WGI_${code}.SC`,
  theme: "governance",
  label,
  unit: "score, 0 to 100",
  source: "worldbank",
  freq: "year",
  reading: "higher",
  basis:
    "The World Bank defines the score so that higher means better governance. It is built from surveys of perceptions and comes with a margin of error, so only moves of 3 points or more are counted.",
  flat: { points: 3 },
  digits: 1,
});

export const INDICATORS: Indicator[] = [
  // ─── Displacement ───
  {
    id: "refugees",
    theme: "displacement",
    label: "Syrian refugees abroad",
    unit: "people",
    source: "unhcr",
    freq: "year",
    reading: "lower",
    basis: "Fewer Syrians living as refugees abroad means more have been able to return or no longer need protection.",
    flat: FIVE_PERCENT,
    note: "The figure for the current year is UNHCR's mid-year count; the others are end-of-year counts.",
    digits: 2,
    compact: true,
  },
  {
    id: "returns",
    theme: "displacement",
    label: "Refugees returning in the year",
    unit: "people a year",
    source: "unhcr",
    freq: "year",
    reading: "higher",
    lastYearBefore: 2023,
    completeYearsOnly: true,
    basis:
      "More refugees returning is read as better. It counts only returns UNHCR verified, so the real number is likely higher, and a return is not always voluntary or lasting.",
    flat: FIVE_PERCENT,
    note: "2024 is not used as the 'before' year: most of its returns came in the weeks after the fall.",
    digits: 2,
    compact: true,
  },
  {
    id: "idps",
    theme: "displacement",
    label: "People displaced inside Syria (UNHCR)",
    unit: "people",
    source: "unhcr",
    freq: "year",
    reading: "lower",
    basis: "Fewer people displaced from their homes inside the country is better.",
    flat: FIVE_PERCENT,
    note: "When UNHCR has no new count, it carries the previous year's figure forward; a repeated figure is not a new count.",
    digits: 2,
    compact: true,
  },
  {
    id: "idps-dtm",
    theme: "displacement",
    label: "People displaced inside Syria (IOM count)",
    unit: "people",
    source: "dtm",
    freq: "month",
    reading: "lower",
    sinceFirst: true,
    basis: "Fewer people displaced from their homes inside the country is better.",
    flat: FIVE_PERCENT,
    note: "IOM began counting across all of Syria in February 2025, so there is no figure from before the fall. This compares the first count with the latest, and is not comparable with UNHCR's figure.",
    digits: 2,
    compact: true,
  },

  // ─── Violence ───
  {
    id: "conflict-deaths",
    theme: "security",
    label: "Deaths in political violence",
    unit: "deaths a month",
    source: "acled",
    freq: "month",
    reading: "lower",
    basis: "Fewer people killed in fighting, attacks and other political violence is better. ACLED counts deaths reported in the media and by local partners, so the figures are estimates.",
    flat: TEN_PERCENT,
    digits: 0,
  },
  {
    id: "ucdp-deaths",
    theme: "security",
    label: "Deaths in organised violence (UCDP)",
    unit: "deaths a month",
    source: "ucdp",
    freq: "month",
    reading: "lower",
    basis:
      "Fewer people killed in fighting between armed groups and in violence against civilians is better. UCDP's best estimate, from news reports it checks event by event. Its records for Syria go back to 1989, so this is the long view of the war; ACLED's figures above start only in 2017.",
    flat: TEN_PERCENT,
    note: "UCDP publishes each year's figures in the middle of the next, after checking them, so this series ends earlier than ACLED's and has no figure since the fall yet. A month with no recorded events counts as 0. Some UCDP records are tolls covering several months; their deaths are spread evenly over those months.",
    digits: 0,
  },
  {
    id: "civilian-deaths",
    theme: "security",
    label: "Civilians killed in attacks on civilians",
    unit: "deaths a month",
    source: "acled",
    freq: "month",
    reading: "lower",
    basis: "Fewer civilians killed in attacks aimed at them is better. These deaths are also counted in the measure above.",
    flat: TEN_PERCENT,
    digits: 0,
  },
  {
    id: "conflict-events",
    theme: "security",
    label: "Incidents of political violence",
    unit: "incidents a month",
    source: "acled",
    freq: "month",
    reading: "lower",
    basis: "Fewer battles, explosions, attacks and other violent incidents is better.",
    flat: TEN_PERCENT,
    digits: 0,
  },
  {
    id: "demonstrations",
    theme: "security",
    label: "Demonstrations",
    unit: "events a month",
    source: "acled",
    freq: "month",
    reading: "context",
    basis: "Not read: more protests can mean more grievance or more freedom to protest.",
    flat: TEN_PERCENT,
    digits: 0,
  },

  // ─── Economy ───
  {
    id: "food-prices",
    theme: "economy",
    label: "Price of staple foods",
    unit: "index, the year before the fall = 100",
    source: "wfp",
    freq: "month",
    reading: "lower",
    basis:
      "Cheaper staples are better for households. The index follows eleven staples WFP prices in markets across Syria every month (bread, rice, sugar, oil, lentils, bulgur, flour, potatoes, tomatoes, eggs, chicken): the national median price of each, in Syrian pounds, compared with its average from December 2023 to November 2024, and averaged with equal weights.",
    flat: FIVE_PERCENT,
    note: "Prices are in new Syrian pounds throughout: WFP converted its older figures when the new pound replaced the old one at 100 to 1 in January 2026. Before 2016 WFP priced only six to eight of the eleven staples, so the index for those years rests on fewer foods.",
    digits: 0,
  },
  {
    id: "real-wage",
    theme: "economy",
    label: "What a day's unskilled wage buys",
    unit: "index, the year before the fall = 100",
    source: "wfp",
    freq: "month",
    reading: "higher",
    basis:
      "WFP's monthly daily wage for unskilled labour, divided by the staple food index above: whether a day's work buys more or less food than before. Higher is better.",
    flat: FIVE_PERCENT,
    digits: 0,
  },
  {
    id: "diesel",
    theme: "economy",
    label: "Price of diesel on the market",
    unit: "Syrian pounds a litre",
    source: "wfp",
    freq: "month",
    reading: "lower",
    basis: "Cheaper fuel is better for households, farmers and transport. National median of WFP's market prices.",
    flat: FIVE_PERCENT,
    note: "Before the fall WFP recorded two prices: a subsidised, rationed one (about 20 pounds a litre in 2024) and the parallel-market price (about 143). This is the market price. The two merged into one price after the fall, so people who had relied on the ration faced a much larger rise than this shows.",
    digits: 1,
  },
  {
    id: "syp-usd",
    theme: "economy",
    label: "Syrian pounds per US dollar",
    unit: "new Syrian pounds per dollar, in markets",
    source: "wfp",
    freq: "month",
    reading: "context",
    basis:
      "Not read: a stronger pound makes imports cheaper but hurts exporters and families living on remittances. Worked out from WFP's prices, which it publishes in both pounds and dollars, so it follows the rate traders actually use.",
    flat: FIVE_PERCENT,
    digits: 0,
  },
  {
    id: "tr-exports",
    theme: "economy",
    label: "Türkiye's exports to Syria",
    unit: "US dollars a month",
    source: "comtrade",
    freq: "month",
    reading: "higher",
    basis:
      "More trade with Syria's largest trading partner is read as a sign of economic activity. These are Türkiye's customs figures; Syria publishes none.",
    flat: TEN_PERCENT,
    prefix: "$",
    digits: 1,
    compact: true,
  },
  {
    id: "tr-imports",
    theme: "economy",
    label: "Syria's exports to Türkiye",
    unit: "US dollars a month",
    source: "comtrade",
    freq: "month",
    reading: "higher",
    basis: "More Syrian goods sold abroad is better for Syrian producers. Türkiye's customs figures for imports from Syria.",
    flat: TEN_PERCENT,
    prefix: "$",
    digits: 1,
    compact: true,
  },
  {
    id: "SL.UEM.TOTL.ZS",
    theme: "economy",
    label: "Unemployment",
    unit: "% of the labour force",
    source: "worldbank",
    freq: "year",
    reading: "lower",
    basis: "Lower unemployment is better. This is the ILO's modelled estimate, not a survey, so treat it with care.",
    flat: { points: 1 },
    suffix: "%",
    digits: 1,
  },
  {
    id: "SP.POP.TOTL",
    theme: "economy",
    label: "Population",
    unit: "people",
    source: "worldbank",
    freq: "year",
    reading: "context",
    basis: "Not read: shown for scale.",
    flat: FIVE_PERCENT,
    digits: 2,
    compact: true,
  },

  // ─── Aid ───
  {
    id: "people-in-need",
    theme: "aid",
    label: "People in need of humanitarian help",
    unit: "people",
    source: "ocha",
    freq: "year",
    reading: "lower",
    basis: "Fewer people needing aid to meet basic needs is better. From the UN's yearly humanitarian needs overview.",
    flat: FIVE_PERCENT,
    digits: 2,
    compact: true,
  },
  {
    id: "appeal-funded",
    theme: "aid",
    label: "Share of the UN's aid appeal funded",
    unit: "% of the money asked for",
    source: "ocha",
    freq: "year",
    reading: "higher",
    completeYearsOnly: true,
    basis: "A better-funded appeal means more of the planned aid reaches people.",
    flat: { points: 5 },
    note: "2025's appeal was a flash appeal, not a full response plan. The current year's appeal is still collecting money, so it is shown but not read.",
    suffix: "%",
    digits: 0,
  },

  // ─── Governance ───
  wgi("VA", "Voice and accountability"),
  wgi("PV", "Political stability and absence of violence"),
  wgi("GE", "Government effectiveness"),
  wgi("RQ", "Regulatory quality"),
  wgi("RL", "Rule of law"),
  wgi("CC", "Control of corruption"),
  {
    id: "vdem-electoral",
    theme: "governance",
    label: "Electoral democracy (V-Dem)",
    unit: "index, 0 to 1",
    source: "vdem",
    freq: "year",
    reading: "higher",
    basis: "V-Dem's index of free and fair elections, freedom of expression and association. Higher is more democratic.",
    flat: { points: 0.03 },
    digits: 3,
  },
  {
    id: "vdem-rights",
    theme: "governance",
    label: "Human rights (V-Dem)",
    unit: "index, 0 to 1",
    source: "vdem",
    freq: "year",
    reading: "higher",
    basis: "V-Dem's index of physical integrity and civil liberties: freedom from torture and political killing, and freedom of movement, religion and speech. Higher is better.",
    flat: { points: 0.03 },
    digits: 3,
  },
  {
    id: "fh-total",
    theme: "governance",
    label: "Freedom in the World score",
    unit: "score, 0 to 100",
    source: "fh",
    freq: "year",
    reading: "higher",
    basis: "Freedom House's yearly score of political rights and civil liberties. Higher is freer.",
    flat: { points: 3 },
    note: "Dated by the year the edition describes: the 2026 edition covers 2025. Freedom House's political-rights and civil-liberties scores added together, as published by Our World in Data, which adds each new edition some time after Freedom House publishes it.",
    digits: 0,
  },
  {
    id: "rsf-rank",
    theme: "governance",
    label: "Press freedom rank (RSF)",
    unit: "rank of 180, 1 = freest",
    source: "rsf",
    freq: "year",
    reading: "lower",
    basis: "Reporters Without Borders' World Press Freedom Index. A lower rank is freer. A rank also moves when other countries change.",
    flat: { points: 5 },
    note: "Dated by the year the edition mostly describes: the 2026 edition covers 2025. From the 2013 edition on, since when each edition has covered the year before it; the 2013 edition ranked 179 countries.",
    digits: 0,
  },
  {
    id: "cpi",
    theme: "governance",
    label: "Corruption Perceptions Index",
    unit: "score, 0 to 100",
    source: "ti",
    freq: "year",
    reading: "higher",
    history: "owid",
    basis: "Transparency International's score of perceived public-sector corruption. Higher is cleaner.",
    flat: { points: 3 },
    note: "Earlier years, from 2012 when the current scale began, come from Our World in Data. Editions from 2025 on come straight from the results spreadsheet Transparency International publishes with each edition.",
    digits: 0,
  },

  // ─── Connectivity ───
  {
    id: "internet-traffic",
    theme: "connectivity",
    label: "Internet traffic",
    unit: "index, the year before the fall = 100",
    source: "radar",
    freq: "week",
    reading: "higher",
    basis:
      "More internet traffic from Syria is read as more people online and fewer shutdowns. Cloudflare publishes traffic as a relative series, not a count, so it is shown as an index.",
    flat: TEN_PERCENT,
    note: "Cloudflare's figures for Syria start in 2022. Cloudflare sees only traffic to the sites and services it carries. After sanctions were lifted, many international services stopped blocking Syrian users, so part of the rise is more of the internet becoming reachable, not only more use. Cloudflare limits each request to about a year, so the series is joined from overlapping yearly windows.",
    digits: 0,
  },
];

/** A figure as text: "$276.7M", "43%"; in Arabic "٢٧٦٫٧ مليون دولار", "٤٣٪". */
export function formatValue(ind: Pick<Indicator, "prefix" | "suffix" | "digits" | "compact">, v: number, lang: Lang = "en"): string {
  const locale = LOCALE[lang];
  const n = ind.compact
    ? v.toLocaleString(locale, { notation: "compact", maximumFractionDigits: ind.digits })
    : v.toLocaleString(locale, { maximumFractionDigits: ind.digits, minimumFractionDigits: 0 });
  if (lang === "ar") return `${n}${ind.suffix === "%" ? "٪" : (ind.suffix ?? "")}${ind.prefix === "$" ? " دولار" : ""}`;
  return `${ind.prefix ?? ""}${n}${ind.suffix ?? ""}`;
}
