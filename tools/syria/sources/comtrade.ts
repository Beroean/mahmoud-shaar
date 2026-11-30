/**
 * UN Comtrade (needs COMTRADE_KEY): Türkiye's monthly trade with Syria, from Türkiye's customs.
 * Syria reports nothing to Comtrade, so its partners' figures ("mirror" data) are the only source.
 */
import { nextMonth } from "../../../src/pages/syria/time";
import { getJson, sleep } from "../http";
import { type SeriesMap, toPoints } from "../series";

const TURKIYE = 792;
const SYRIA = 760;
/** Comtrade takes at most 12 periods a call, and about one call a second on the free tier. */
const PER_CALL = 12;

interface Row {
  period: string | number;
  flowCode: string;
  primaryValue: number;
}

/** Months from Jan 2000 to the current one, as YYYYMM. */
export function months(now: Date): string[] {
  const out: string[] = [];
  const last = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  for (let d = "2000-01"; d <= last; d = nextMonth(d)) out.push(d.replace("-", ""));
  return out;
}

/** Türkiye's exports to and imports from Syria by month, in dollars. */
export function parseComtrade(rows: Row[]): SeriesMap {
  const exp = new Map<string, number>();
  const imp = new Map<string, number>();
  for (const r of rows) {
    const p = String(r.period);
    const month = `${p.slice(0, 4)}-${p.slice(4, 6)}`;
    if (r.flowCode === "X") exp.set(month, r.primaryValue);
    else if (r.flowCode === "M") imp.set(month, r.primaryValue);
  }
  return { "tr-exports": toPoints(exp), "tr-imports": toPoints(imp) };
}

export async function fetchComtrade(key: string, now = new Date()): Promise<SeriesMap> {
  const all = months(now);
  const rows: Row[] = [];
  for (let i = 0; i < all.length; i += PER_CALL) {
    if (i) await sleep(1500);
    // Totals only: without customsCode/motCode/partner2Code the breakdowns repeat each total.
    const q = new URLSearchParams({
      reporterCode: String(TURKIYE),
      partnerCode: String(SYRIA),
      period: all.slice(i, i + PER_CALL).join(","),
      cmdCode: "TOTAL",
      flowCode: "X,M",
      customsCode: "C00",
      motCode: "0",
      partner2Code: "0",
    });
    const j = await getJson<{ data?: Row[] }>(`https://comtradeapi.un.org/data/v1/get/C/M/HS?${q}`, {
      "Ocp-Apim-Subscription-Key": key,
    });
    rows.push(...(j.data ?? []));
  }
  return parseComtrade(rows);
}
