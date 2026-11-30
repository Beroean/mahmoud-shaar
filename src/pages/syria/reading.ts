/**
 * Reads one measure as better, worse or little changed since the fall of the Assad government, by
 * a fixed rule anyone can redo from the two figures the page shows:
 *
 *   yearly figures    the last figure from before the fall (by default 2024, the year it fell in
 *                     December) against the latest figure from 2025 on
 *   monthly figures   the average of the twelve months before the fall (Dec 2023 – Nov 2024)
 *                     against the average of the latest three months
 *   weekly figures    the same, with the latest twelve weeks
 *
 * Averages smooth out a single bad or good month without fitting any trend. Nothing else enters
 * the reading.
 */
import { LOCALE, type Lang, MONTHS, arDigits, digits } from "./i18n";
import { FALL, type FlatRule, type Indicator } from "./indicators";

/** One figure: [date, value], dated "YYYY", "YYYY-MM" or "YYYY-MM-DD". */
export type Point = [date: string, value: number];

export type Verdict =
  | "better"
  | "worse"
  | "flat"
  /** Shown, not read. */
  | "context"
  /** No figure since the fall yet. */
  | "early"
  /** No figure from before the fall. */
  | "nobase";

/** One side of the comparison: a single figure or an average over a span of dates. */
export interface Side {
  value: number;
  /** First and last date the figure covers (the same for a single figure). */
  from: string;
  to: string;
  /** How many figures were averaged (1 for a single figure). */
  n: number;
}

export interface Reading {
  verdict: Verdict;
  before: Side | null;
  after: Side | null;
  diff: number | null;
  percent: number | null;
}

/** Before-the-fall window for monthly and weekly figures, inclusive. */
export const BASE_FROM = "2023-12";
export const BASE_TO = "2024-11";
/** How many of the latest figures are averaged. */
export const LATEST_MONTHS = 3;
export const LATEST_WEEKS = 12;

const mean = (pts: Point[]) => pts.reduce((s, [, v]) => s + v, 0) / pts.length;
const side = (pts: Point[]): Side => ({ value: mean(pts), from: pts[0][0], to: pts[pts.length - 1][0], n: pts.length });

/** The figures that the "before" side of the reading uses. */
function beforeSide(ind: Indicator, pts: Point[]): Side | null {
  if (!pts.length) return null;
  if (ind.sinceFirst) return side([pts[0]]);
  if (ind.freq === "year") {
    const last = ind.lastYearBefore ?? Number(FALL.slice(0, 4));
    const before = pts.filter(([d]) => Number(d) <= last);
    return before.length ? side([before[before.length - 1]]) : null;
  }
  const inBase = pts.filter(([d]) => d.slice(0, 7) >= BASE_FROM && d.slice(0, 7) <= BASE_TO);
  // At least half the year, so one or two figures don't stand for the whole year.
  const need = ind.freq === "month" ? 6 : 26;
  return inBase.length >= need ? side(inBase) : null;
}

/** The figures that the "since" side uses. `year` is the current year, for unfinished yearly flows. */
function afterSide(ind: Indicator, pts: Point[], year: number): Side | null {
  if (ind.freq === "year") {
    const firstAfter = Number(FALL.slice(0, 4)) + 1;
    const after = pts.filter(([d]) => Number(d) >= firstAfter && (!ind.completeYearsOnly || Number(d) < year));
    return after.length ? side([after[after.length - 1]]) : null;
  }
  const since = pts.filter(([d]) => (ind.freq === "month" ? d > FALL.slice(0, 7) : d >= FALL));
  if (!since.length) return null;
  if (ind.sinceFirst) return side([since[since.length - 1]]);
  const latest = since[since.length - 1][0];
  const recent =
    ind.freq === "month"
      ? since.filter(([d]) => monthsBetween(d, latest) < LATEST_MONTHS)
      : since.filter(([d]) => daysBetween(d, latest) < LATEST_WEEKS * 7);
  return side(recent);
}

const monthsBetween = (a: string, b: string) =>
  (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

export function isSmall(flat: FlatRule, diff: number, percent: number | null) {
  return "points" in flat ? Math.abs(diff) < flat.points : percent !== null && Math.abs(percent) < flat.percent;
}

/**
 * @param points the measure's figures, oldest first
 * @param year the current year (a yearly flow's figure for it is unfinished)
 */
export function readSince(ind: Indicator, points: Point[], year: number): Reading {
  const before = beforeSide(ind, points);
  const after = afterSide(ind, points, year);
  if (!after) return { verdict: "early", before, after, diff: null, percent: null };
  if (!before) return { verdict: "nobase", before, after, diff: null, percent: null };
  const diff = after.value - before.value;
  const percent = before.value !== 0 ? (diff / Math.abs(before.value)) * 100 : null;
  const change = { before, after, diff, percent };
  if (ind.reading === "context") return { verdict: "context", ...change };
  if (diff === 0 || isSmall(ind.flat, diff, percent)) return { verdict: "flat", ...change };
  return { verdict: diff > 0 === (ind.reading === "higher") ? "better" : "worse", ...change };
}

export type Tally = Record<"better" | "worse" | "flat" | "none", number>;

/** Counts readings; "context" is not counted, "early" and "nobase" count as no reading. */
export function tally(verdicts: Verdict[]): Tally {
  const t: Tally = { better: 0, worse: 0, flat: 0, none: 0 };
  for (const v of verdicts) {
    if (v === "context") continue;
    if (v === "early" || v === "nobase") t.none++;
    else t[v]++;
  }
  return t;
}

/** "2025", "Mar 2025" or "3 Mar 2025" (in Arabic, "آذار ٢٠٢٥"). */
export function dateText(d: string, lang: Lang = "en"): string {
  const [y, m, day] = d.split("-");
  if (!m) return digits(lang, y);
  const month = `${MONTHS[lang][Number(m) - 1]} ${y}`;
  return digits(lang, day ? `${Number(day)} ${month}` : month);
}

/** What a side covers, in words: "2024", "Mar 2025", or "Dec 2023 – Nov 2024 average". */
export function sideText(s: Side, lang: Lang = "en"): string {
  if (s.n === 1) return dateText(s.from, lang);
  const span = `${dateText(s.from, lang)} – ${dateText(s.to, lang)}`;
  return lang === "ar" ? `متوسط ${span}` : `${span} average`;
}

/** Arabic counted nouns: the plural after 3 to 10, the singular otherwise. */
const counted = (n: number, one: string, many: string) => (Number.isInteger(n) && n >= 3 && n <= 10 ? many : one);

/** The little-change rule in words. */
export function flatRuleText(ind: Indicator, lang: Lang = "en"): string {
  const rank = ind.unit.startsWith("rank");
  if (lang === "ar") {
    if ("percent" in ind.flat) return arDigits(`أقل من ${ind.flat.percent}% من رقم «قبل»`);
    const n = ind.flat.points;
    const unit =
      ind.suffix === "%" ? counted(n, "نقطة مئوية", "نقاط مئوية") : rank ? counted(n, "مرتبة", "مراتب") : counted(n, "نقطة", "نقاط");
    return `أقل من ${new Intl.NumberFormat(LOCALE.ar).format(n)} ${unit}`;
  }
  if ("percent" in ind.flat) return `less than ${ind.flat.percent}% of the "before" figure`;
  const unit = ind.suffix === "%" ? "percentage point" : rank ? "place" : "point";
  return `less than ${ind.flat.points} ${unit}${ind.flat.points === 1 ? "" : "s"}`;
}
