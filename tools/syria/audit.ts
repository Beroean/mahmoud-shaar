/**
 * The Syria tracker's weekly audit: a fixed list of checks on the built data and on the page's own
 * words. The nightly build refreshes the figures, but some sentences state facts about them ("UCDP
 * has no figure since the fall yet", "Cloudflare's figures start in 2022") and nothing updates
 * those. Each check here pairs such a claim with a test on the data, so it is flagged the week it
 * stops being true. Other checks watch the pipeline: a feed that keeps failing, a measure with no
 * figures, an index edition that should have appeared by now.
 *
 *   npm run syria:audit                       report on public/data/syria/data.json (run `npm run syria` first)
 *   npm run syria:audit -- --json out.json    also write the report as JSON
 *   npm run syria:audit -- --strict           exit 1 if anything needs review (CI, after a fix)
 *
 * Every check ends as PASS, REVIEW (needs a person, or Claude following
 * .claude/skills/syria-audit/SKILL.md) or SNOOZED (a REVIEW put off, with a reason and an end date,
 * in content/syria/audit-snoozed.yaml). When run in GitHub Actions it also sets the step output
 * `review` to true or false, so the workflow only starts Claude when there is something to do.
 *
 * When a check's claim text can't be found (someone reworded the sentence), the check is REVIEW
 * too: the sentence and the check must be changed together.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";
import { INDICATORS_AR } from "../../src/pages/syria/ar";
import type { SyriaData } from "../../src/pages/syria/data";
import { arDigits } from "../../src/pages/syria/i18n";
import { INDICATORS } from "../../src/pages/syria/indicators";
import type { Point } from "../../src/pages/syria/reading";
import { STRINGS } from "../../src/pages/syria/strings";
import { loadCurated } from "./curated";
import { getJson } from "./http";

const ROOT = resolve(import.meta.dirname, "../..");
const DATA = resolve(ROOT, "public/data/syria/data.json");
const SNOOZED = resolve(ROOT, "content/syria/audit-snoozed.yaml");
const CURATED = resolve(ROOT, "content/syria/curated.yaml");

/**
 * A feed that fails is only flagged once its last good download is this old: publishers are down or
 * rate-limit now and then, and the build keeps their last good figures meanwhile.
 */
export const FEED_STALE_DAYS = 7;

/** The longest a check may be snoozed, so nothing is silenced for good. */
export const MAX_SNOOZE_DAYS = 120;

export type Status = "PASS" | "REVIEW" | "SNOOZED";

/** Where a claim is written: the text it must contain, and how to read that text now. */
interface Anchor {
  /** For the report, e.g. "indicators.ts › ucdp-deaths › note". */
  where: string;
  get: () => string | undefined;
  /** Written with Western digits; Arabic anchors are compared after arDigits. */
  text: string;
  lang: "en" | "ar";
}

export interface Ctx {
  data: SyriaData;
  today: Date;
  /** Syria's IMF GDP series, year → value; injected so tests don't call the IMF. */
  imfGdp: () => Promise<Record<string, number | null>>;
  curatedWarnings: string[];
}

export interface Check {
  id: string;
  /** The claim or rule, in plain words. */
  claim: string;
  anchors?: Anchor[];
  /** True when the claim still holds; evidence says what was found either way. */
  test: (ctx: Ctx) => Promise<{ ok: boolean; evidence: string }> | { ok: boolean; evidence: string };
  /** What to do when it fails: the instruction Claude (or a person) follows. */
  fix: string;
}

export interface Result {
  id: string;
  status: Status;
  claim: string;
  evidence: string;
  fix: string;
  where: string[];
  snoozed?: { until: string; reason: string };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const note = (id: string, lang: "en" | "ar") => () =>
  lang === "en" ? INDICATORS.find((i) => i.id === id)?.note : INDICATORS_AR[id]?.note;
const basis = (id: string, lang: "en" | "ar") => () =>
  lang === "en" ? INDICATORS.find((i) => i.id === id)?.basis : INDICATORS_AR[id]?.basis;
const cannotTell = (lang: "en" | "ar") => () => STRINGS[lang].cannotTell.join("\n");

const series = (ctx: Ctx, id: string): Point[] => ctx.data.series[id] ?? [];
const first = (ctx: Ctx, id: string) => series(ctx, id)[0]?.[0];
const last = (ctx: Ctx, id: string) => series(ctx, id).at(-1)?.[0];
const year = (ctx: Ctx) => ctx.today.getUTCFullYear();
const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * A yearly index whose edition for last year should be out by a given month: before then any
 * figure is fine, from then on the latest year must be last year or later.
 */
function edition(id: string, publisher: string, fromMonth: number, whereItComesFrom: string): Check {
  const month = new Date(Date.UTC(2000, fromMonth - 1)).toLocaleString("en", { month: "long", timeZone: "UTC" });
  return {
    id: `edition-${id}`,
    claim: `From ${month} each year, ${publisher}'s figure for the year before is on the page.`,
    test: (ctx) => {
      const latest = last(ctx, id);
      const due = ctx.today.getUTCMonth() + 1 >= fromMonth ? year(ctx) - 1 : year(ctx) - 2;
      return { ok: !!latest && Number(latest) >= due, evidence: `latest year ${latest ?? "none"}; expected ${due} or later by now` };
    },
    fix: `${whereItComesFrom} If the publisher has released the edition but the source we read has not, or the publisher is late, snooze this check until about when it should appear, saying why. Never type the figure in by hand.`,
  };
}

// ─── The checks ───────────────────────────────────────────────────────────────

export const CHECKS: Check[] = [
  // Claims in the page's words.
  {
    id: "refugees-current-year",
    claim: "The refugees note says the current year's figure is UNHCR's mid-year count, so the latest figure must be for the current year.",
    anchors: [
      { where: "indicators.ts › refugees › note", get: note("refugees", "en"), text: "The figure for the current year is UNHCR's mid-year count", lang: "en" },
      { where: "ar.ts › refugees › note", get: note("refugees", "ar"), text: "رقم السنة الجارية هو إحصاء المفوضية في منتصف العام", lang: "ar" },
    ],
    test: (ctx) => ({ ok: last(ctx, "refugees") === String(year(ctx)), evidence: `latest refugees figure is for ${last(ctx, "refugees") ?? "no year"}; this year is ${year(ctx)}` }),
    fix: "Early in a year UNHCR has no mid-year count for it yet, so the latest figure is last year's mid-year count. Reword the note in both languages so it is true whichever year is latest (for example: \"The latest year's figure may be UNHCR's mid-year count; the others are end-of-year counts.\"), then update this check's anchors and test to match.",
  },
  {
    id: "dtm-starts-feb-2025",
    claim: "The IOM note says its countrywide count began in February 2025.",
    anchors: [
      { where: "indicators.ts › idps-dtm › note", get: note("idps-dtm", "en"), text: "IOM began counting across all of Syria in February 2025", lang: "en" },
      { where: "ar.ts › idps-dtm › note", get: note("idps-dtm", "ar"), text: "بدأت المنظمة الدولية للهجرة إحصاءها في كل سوريا في شباط 2025", lang: "ar" },
    ],
    test: (ctx) => ({ ok: first(ctx, "idps-dtm") === "2025-02", evidence: `first IOM figure is for ${first(ctx, "idps-dtm") ?? "nothing"}` }),
    fix: "If IOM's series now starts elsewhere, check its dataset on HDX (syr-iom-dtm-from-api), correct the month in both languages, and update this check.",
  },
  {
    id: "ucdp-none-since-fall",
    claim: "The UCDP note says it has no figure since the fall yet, so its latest month must be December 2024 or earlier.",
    anchors: [
      { where: "indicators.ts › ucdp-deaths › note", get: note("ucdp-deaths", "en"), text: "has no figure since the fall yet", lang: "en" },
      { where: "ar.ts › ucdp-deaths › note", get: note("ucdp-deaths", "ar"), text: "وليس فيها بعدُ رقم لما بعد السقوط", lang: "ar" },
    ],
    test: (ctx) => ({ ok: (last(ctx, "ucdp-deaths") ?? "") < "2025-01", evidence: `latest UCDP month is ${last(ctx, "ucdp-deaths") ?? "none"}` }),
    fix: "UCDP has published figures since the fall. Remove that clause from the note in both languages (keep the rest: it still ends earlier than ACLED's series), then delete this check and its test in tools/syria/audit.test.ts.",
  },
  {
    id: "acled-starts-2017",
    claim: "The UCDP basis says ACLED's figures start only in 2017.",
    anchors: [
      { where: "indicators.ts › ucdp-deaths › basis", get: basis("ucdp-deaths", "en"), text: "ACLED's figures above start only in 2017", lang: "en" },
      { where: "ar.ts › ucdp-deaths › basis", get: basis("ucdp-deaths", "ar"), text: "أما أرقام «أكليد» أعلاه فتبدأ في 2017", lang: "ar" },
    ],
    test: (ctx) => ({ ok: (first(ctx, "conflict-deaths") ?? "").startsWith("2017"), evidence: `first ACLED month is ${first(ctx, "conflict-deaths") ?? "none"}` }),
    fix: "Correct the year in both languages to the year of the first ACLED figure, and update this check.",
  },
  {
    id: "diesel-market-2024",
    claim: "The diesel note gives the 2024 market price as about 143 pounds a litre: the 2024 average must be within 10% of that.",
    anchors: [
      { where: "indicators.ts › diesel › note", get: note("diesel", "en"), text: "the parallel-market price (about 143)", lang: "en" },
      { where: "ar.ts › diesel › note", get: note("diesel", "ar"), text: "وسعر السوق الموازية (نحو 143)", lang: "ar" },
    ],
    test: (ctx) => {
      const y = series(ctx, "diesel").filter(([d]) => d.startsWith("2024"));
      const avg = y.length ? y.reduce((s, [, v]) => s + v, 0) / y.length : NaN;
      return { ok: Math.abs(avg / 143 - 1) <= 0.1, evidence: `2024 average market price ${Number.isFinite(avg) ? avg.toFixed(1) : "unknown"} from ${y.length} months` };
    },
    fix: "WFP has revised its 2024 prices. Round the new 2024 average to a whole number, put it in the note in both languages, and update this check's anchors and target.",
  },
  {
    id: "radar-starts-2022",
    claim: "The internet note says Cloudflare's figures for Syria start in 2022: the first week must begin between 25 December 2021 and the end of January 2022.",
    anchors: [
      { where: "indicators.ts › internet-traffic › note", get: note("internet-traffic", "en"), text: "Cloudflare's figures for Syria start in 2022", lang: "en" },
      { where: "ar.ts › internet-traffic › note", get: note("internet-traffic", "ar"), text: "تبدأ أرقام كلاودفلير عن سوريا في 2022", lang: "ar" },
    ],
    test: (ctx) => {
      const d = first(ctx, "internet-traffic") ?? "";
      return { ok: d >= "2021-12-25" && d <= "2022-01-31", evidence: `first Cloudflare week starts ${d || "never"}` };
    },
    fix: "Correct the year in both languages to the year of the first Cloudflare figure, and update this check.",
  },
  {
    id: "appeal-current-year",
    claim: "The appeal note speaks of the current year's appeal, so there must be a figure for the current year.",
    anchors: [
      { where: "indicators.ts › appeal-funded › note", get: note("appeal-funded", "en"), text: "The current year's appeal is still collecting money", lang: "en" },
      { where: "ar.ts › appeal-funded › note", get: note("appeal-funded", "ar"), text: "ونداء السنة الجارية ما زال يجمع الأموال", lang: "ar" },
    ],
    test: (ctx) => ({ ok: last(ctx, "appeal-funded") === String(year(ctx)), evidence: `latest appeal figure is for ${last(ctx, "appeal-funded") ?? "no year"}; this year is ${year(ctx)}` }),
    fix: "Early in a year OCHA may have no appeal for it yet. If so, snooze this check until 1 April with that reason. If the year is well under way and there is still none, look at OCHA FTS for Syria and report what you find.",
  },
  {
    id: "imf-no-gdp-since-2010",
    claim: "The page says the IMF has published no GDP figure for Syria since 2010.",
    anchors: [
      { where: "strings.ts › cannotTell", get: cannotTell("en"), text: "the IMF has published none since 2010", lang: "en" },
      { where: "strings.ts › cannotTell (Arabic)", get: cannotTell("ar"), text: "ولم ينشر صندوق النقد الدولي أي رقم منذ 2010", lang: "ar" },
    ],
    // The IMF's site turns away some servers (GitHub's runners among them, with a 403), so an IMF
    // that can't be reached is noted and not flagged: there would be nothing to do about it.
    test: async (ctx) => {
      try {
        const v = await ctx.imfGdp();
        const years = Object.keys(v).filter((y) => v[y] !== null && Number.isFinite(v[y]));
        const latest = years.sort().at(-1);
        return { ok: !latest || latest <= "2010", evidence: `latest IMF GDP (NGDPD) year for Syria: ${latest ?? "none"}` };
      } catch (e) {
        return { ok: true, evidence: `not checked: could not reach the IMF DataMapper API (${(e as Error).message.slice(0, 80)})` };
      }
    },
    fix: `If the IMF has published newer figures, this is news for the owner: do not rewrite the sentence yourself. Snooze the check for 120 days with the reason "IMF now has GDP for <year>: owner to decide whether to change the sentence or add GDP as a measure", and put that first in the PR description.`,
  },

  // Index editions that should be out by now.
  edition("fh-total", "Freedom House", 6, "Freedom House's figures come from Our World in Data (tools/syria/sources/owid.ts), which adds each edition some months after it comes out."),
  edition("rsf-rank", "Reporters Without Borders", 6, "RSF's ranks come from the CSV RSF publishes for each edition (tools/syria/sources/rsf.ts). If the feed failed, see feeds-ok."),
  edition("cpi", "Transparency International", 4, "CPI scores come from the results spreadsheet TI publishes with each edition (tools/syria/sources/ti.ts). If the feed failed, see feeds-ok."),
  edition("vdem-electoral", "V-Dem", 7, "V-Dem's indices come from Our World in Data (tools/syria/sources/owid.ts)."),
  edition("GOV_WGI_VA.SC", "the World Bank's governance indicators", 12, "The WGI come from the World Bank's WGI download (tools/wdi/build.ts)."),

  // The pipeline.
  {
    id: "feeds-ok",
    claim: `Every feed has downloaded successfully in the last ${FEED_STALE_DAYS} days (one that failed only this time is noted, not flagged).`,
    test: (ctx) => {
      const failed = Object.entries(ctx.data.feeds).filter(([k, f]) => k !== "curated" && !f.ok);
      const age = (at: string | null) => (at ? (ctx.today.getTime() - Date.parse(at)) / 86_400_000 : Infinity);
      const stale = failed.filter(([, f]) => age(f.fetchedAt) > FEED_STALE_DAYS);
      const say = ([k, f]: (typeof failed)[number]) => `${k}: ${f.error ?? "failed"} (last good download ${f.fetchedAt?.slice(0, 10) ?? "never"})`;
      if (!failed.length) return { ok: true, evidence: "all feeds ok" };
      return { ok: !stale.length, evidence: stale.length ? stale.map(say).join("; ") : `failed this time only: ${failed.map(say).join("; ")}` };
    },
    fix: "The feed has had no good download for over a week. Run `npm run syria -- --only <feed>` to reproduce. If the publisher moved a file or changed a column, fix the source module in tools/syria/sources/ and its test in tools/syria/sources.test.ts, keeping the figures the same where both old and new exist. If the publisher is simply down, or a key is missing in CI, snooze for 7 days with the error as the reason.",
  },
  {
    id: "measures-have-figures",
    claim: "Every measure on the page has at least one figure.",
    test: (ctx) => {
      const empty = INDICATORS.filter((i) => !ctx.data.series[i.id]?.length).map((i) => i.id);
      return { ok: !empty.length, evidence: empty.length ? `no figures for ${empty.join(", ")}` : `all ${INDICATORS.length} measures have figures` };
    },
    fix: "Find which feed should supply the measure (its source in src/pages/syria/indicators.ts) and treat it as a failing feed (see feeds-ok).",
  },
  {
    id: "curated-checked",
    claim: "Every hand-entered entry in content/syria/curated.yaml was checked against its source in the last 90 days.",
    test: (ctx) => ({ ok: !ctx.curatedWarnings.length, evidence: ctx.curatedWarnings.length ? ctx.curatedWarnings.join("; ") : "nothing overdue" }),
    fix: "Open each overdue entry's source. If it still says the same, set `checked` to today. If it says something different, correct the entry (both languages) and set `checked` to today. If the source is gone, find the same fact at its publisher and replace the link.",
  },
];

// ─── Running ──────────────────────────────────────────────────────────────────

export interface Snooze {
  until: string;
  reason: string;
}

/** content/syria/audit-snoozed.yaml: check id → { until, reason }. Errors for malformed entries. */
export function checkSnoozes(doc: unknown, today: Date): { snoozes: Record<string, Snooze>; errors: string[] } {
  const errors: string[] = [];
  const snoozes: Record<string, Snooze> = {};
  const ids = new Set(CHECKS.map((c) => c.id));
  for (const [id, raw] of Object.entries((doc ?? {}) as Record<string, unknown>)) {
    const e = (raw ?? {}) as Record<string, unknown>;
    const until = e.until instanceof Date ? e.until.toISOString().slice(0, 10) : String(e.until ?? "");
    if (!ids.has(id)) errors.push(`${id}: no check with that id`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || Number.isNaN(Date.parse(until))) errors.push(`${id}: until must be a date, YYYY-MM-DD`);
    else if ((Date.parse(until) - today.getTime()) / 86_400_000 > MAX_SNOOZE_DAYS) errors.push(`${id}: until is more than ${MAX_SNOOZE_DAYS} days away`);
    if (typeof e.reason !== "string" || !e.reason.trim()) errors.push(`${id}: reason is required`);
    snoozes[id] = { until, reason: String(e.reason ?? "") };
  }
  return { snoozes, errors };
}

export async function runAudit(ctx: Ctx, snoozes: Record<string, Snooze> = {}, checks: Check[] = CHECKS): Promise<Result[]> {
  const out: Result[] = [];
  for (const c of checks) {
    const missing = (c.anchors ?? []).filter((a) => !(a.get() ?? "").includes(a.lang === "ar" ? arDigits(a.text) : a.text));
    let ok: boolean;
    let evidence: string;
    if (missing.length) {
      ok = false;
      evidence = `claim text not found in ${missing.map((a) => `${a.where} ("${a.text}")`).join(" and ")}: the sentence changed, so update or delete this check in tools/syria/audit.ts`;
    } else {
      ({ ok, evidence } = await c.test(ctx));
    }
    const snooze = snoozes[c.id];
    const status: Status = ok ? "PASS" : snooze && snooze.until >= iso(ctx.today) ? "SNOOZED" : "REVIEW";
    out.push({
      id: c.id,
      status,
      claim: c.claim,
      evidence,
      fix: c.fix,
      where: (c.anchors ?? []).map((a) => a.where),
      ...(status === "SNOOZED" ? { snoozed: snooze } : {}),
    });
  }
  return out;
}

export function report(results: Result[]): string {
  const lines = results.map((r) => {
    const head = `${r.status.padEnd(7)} ${r.id}: ${r.evidence}`;
    if (r.status === "SNOOZED") return `${head}\n        snoozed until ${r.snoozed!.until}: ${r.snoozed!.reason}`;
    if (r.status === "REVIEW") return `${head}\n        claim: ${r.claim}\n        fix:   ${r.fix}`;
    return head;
  });
  const n = (s: Status) => results.filter((r) => r.status === s).length;
  return `${lines.join("\n")}\n\n${n("PASS")} pass, ${n("REVIEW")} to review, ${n("SNOOZED")} snoozed`;
}

async function main() {
  const args = process.argv.slice(2);
  const jsonOut = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;
  const today = new Date();
  if (!existsSync(DATA)) throw new Error("public/data/syria/data.json is missing: run `npm run syria` first");
  const data = JSON.parse(readFileSync(DATA, "utf8")) as SyriaData;
  const { snoozes, errors } = checkSnoozes(existsSync(SNOOZED) ? parse(readFileSync(SNOOZED, "utf8")) : {}, today);
  if (errors.length) throw new Error(`content/syria/audit-snoozed.yaml:\n  ${errors.join("\n  ")}`);
  const ctx: Ctx = {
    data,
    today,
    curatedWarnings: loadCurated(CURATED, today).warnings,
    imfGdp: async () =>
      (await getJson<{ values?: { NGDPD?: { SYR?: Record<string, number | null> } } }>("https://www.imf.org/external/datamapper/api/v1/NGDPD/SYR")).values?.NGDPD
        ?.SYR ?? {},
  };
  const results = await runAudit(ctx, snoozes);
  console.log(`Syria tracker audit, ${iso(today)}, on data built ${data.builtAt}\n`);
  console.log(report(results));
  const review = results.some((r) => r.status === "REVIEW");
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ date: iso(today), builtAt: data.builtAt, review, results }, null, 2));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `review=${review}\n`);
  if (review && args.includes("--strict")) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(2);
  });
}
