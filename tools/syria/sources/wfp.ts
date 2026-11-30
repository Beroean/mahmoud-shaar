/**
 * WFP's monthly market prices for Syria (HDX, keyless): a staple-food index, what a day's unskilled
 * wage buys, diesel, and the market exchange rate implied by WFP's own pound and dollar prices.
 * WFP publishes everything in new Syrian pounds (it converted older figures at 100 to 1).
 */
import { parse } from "csv-parse/sync";
import type { Point } from "../../../src/pages/syria/reading";
import { hdxCsv } from "../http";
import { type SeriesMap, inBaseYear, median, num, rebase, round, toPoints } from "../series";

/** The staples in the food index: [commodity, unit] as WFP names them. */
export const STAPLES: [string, string][] = [
  ["Bread (shop)", "1.1 KG"],
  ["Rice", "KG"],
  ["Sugar", "KG"],
  ["Oil", "L"],
  ["Lentils", "KG"],
  ["Bulgur", "KG"],
  ["Wheat flour", "KG"],
  ["Potatoes", "KG"],
  ["Tomatoes", "KG"],
  ["Eggs", "30 pcs"],
  ["Meat (chicken, plucked)", "KG"],
];
const WAGE: [string, string] = ["Wage (non-qualified labour)", "Day"];
/**
 * The market price, not "Fuel (diesel)": before the fall that series was the subsidised, rationed
 * price (about a seventh of the market price), so comparing it with today's single price would
 * overstate the rise.
 */
const DIESEL: [string, string] = ["Fuel (diesel, transport, parallel market)", "L"];
/** A month needs at least this many staples priced to get an index figure (before 2016 WFP priced 6 to 8). */
const MIN_STAPLES = 6;

type Row = Record<string, string>;

/** Per [commodity|unit] → month → the national median of markets' retail prices in pounds. */
function medians(rows: Row[]) {
  const prices = new Map<string, Map<string, number[]>>();
  const rates = new Map<string, number[]>();
  for (const r of rows) {
    if (r.currency !== "SYP" || r.pricetype !== "Retail" || !/^\d{4}-\d{2}/.test(r.date ?? "")) continue;
    const price = num(r.price);
    if (!(price > 0)) continue;
    const month = r.date.slice(0, 7);
    const k = `${r.commodity}|${r.unit}`;
    let byMonth = prices.get(k);
    if (!byMonth) prices.set(k, (byMonth = new Map()));
    (byMonth.get(month) ?? byMonth.set(month, []).get(month)!).push(price);
    const usd = num(r.usdprice);
    if (usd > 0) (rates.get(month) ?? rates.set(month, []).get(month)!).push(price / usd);
  }
  const med = new Map<string, Map<string, number>>();
  for (const [k, byMonth] of prices) med.set(k, new Map([...byMonth].map(([m, xs]) => [m, median(xs)])));
  return { med, rate: new Map([...rates].map(([m, xs]) => [m, median(xs)])) };
}

export function parseWfp(csv: string): SeriesMap {
  const all: Row[] = parse(csv, { columns: true, bom: true, skip_empty_lines: true, relax_column_count: true });
  const { med, rate } = medians(all);
  const get = ([c, u]: [string, string]) => med.get(`${c}|${u}`) ?? new Map<string, number>();

  // Each staple relative to its own average over the year before the fall; then the geometric mean.
  const relatives = STAPLES.map((s) => {
    const m = get(s);
    const base = [...m].filter(([d]) => inBaseYear(d)).map(([, v]) => v);
    if (base.length < 6) return new Map<string, number>();
    const b = base.reduce((a, v) => a + v, 0) / base.length;
    return new Map([...m].map(([d, v]) => [d, v / b]));
  });
  const months = [...new Set(relatives.flatMap((r) => [...r.keys()]))].sort();
  const food: Point[] = [];
  for (const month of months) {
    const rs = relatives.map((r) => r.get(month)).filter((v): v is number => v !== undefined);
    if (rs.length < MIN_STAPLES) continue;
    food.push([month, round(Math.exp(rs.reduce((a, v) => a + Math.log(v), 0) / rs.length) * 100)]);
  }

  // A geometric mean of relatives that each average 1 over the base year doesn't itself average
  // exactly 100 there, so rebase once more.
  const foodIndex = rebase(food);
  const wage = rebase(toPoints(get(WAGE)));
  const foodBy = new Map(foodIndex);
  const realWage = rebase(wage.filter(([d]) => foodBy.has(d)).map(([d, w]): Point => [d, round((w / foodBy.get(d)!) * 100)]));

  return {
    "food-prices": foodIndex,
    "real-wage": realWage,
    diesel: toPoints(get(DIESEL)),
    "syp-usd": toPoints(rate),
  };
}

export async function fetchWfp(): Promise<SeriesMap> {
  return parseWfp(await hdxCsv("wfp-food-prices-for-syrian-arab-republic", /wfp_food_prices/));
}
