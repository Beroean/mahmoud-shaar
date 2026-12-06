import { describe, expect, it } from "vitest";
import type { FeedStatus, SyriaData } from "../../src/pages/syria/data";
import { INDICATORS } from "../../src/pages/syria/indicators";
import type { Point } from "../../src/pages/syria/reading";
import { CHECKS, type Check, type Ctx, MAX_SNOOZE_DAYS, checkSnoozes, report, runAudit } from "./audit";

const ok: FeedStatus = { configured: true, ok: true, fetchedAt: "2026-12-06T00:00:00Z", stale: false };
const months = (from: string, to: string, v = 1): Point[] => {
  const out: Point[] = [];
  for (let d = new Date(`${from}-01T00:00:00Z`); d.toISOString().slice(0, 7) <= to; d.setUTCMonth(d.getUTCMonth() + 1)) out.push([d.toISOString().slice(0, 7), v]);
  return out;
};

/** Data on which every check passes, as of 6 December 2026. */
function good(): SyriaData {
  const series: Record<string, Point[]> = Object.fromEntries(INDICATORS.map((i) => [i.id, [["2025", 1]] as Point[]]));
  Object.assign(series, {
    refugees: [["2025", 2], ["2026", 1]],
    "idps-dtm": months("2025-02", "2026-08"),
    "ucdp-deaths": months("2000-01", "2024-12"),
    "conflict-deaths": months("2017-01", "2026-11"),
    diesel: months("2024-01", "2024-12", 143),
    "internet-traffic": [["2021-12-27", 50], ["2026-11-23", 400]],
    "appeal-funded": [["2025", 43], ["2026", 35]],
  });
  return { builtAt: "2026-12-06T00:00:00Z", feeds: { unhcr: ok, owid: ok, curated: ok } as SyriaData["feeds"], series, notes: {}, events: [] };
}

const ctx = (over: Partial<Ctx> = {}, data = good()): Ctx => ({
  data,
  today: new Date("2026-12-06T12:00:00Z"),
  imfGdp: async () => ({ "2009": 50, "2010": 60, "2011": null }),
  curatedWarnings: [],
  ...over,
});
const statusOf = async (c: Ctx, id: string, snoozes = {}) => (await runAudit(c, snoozes)).find((r) => r.id === id)!;

/**
 * A made-up check, for the tests of the audit's machinery: they must not depend on the real checks,
 * which the weekly audit may reword or delete.
 */
const sample: Check = {
  id: "sample",
  claim: "The sample series ends before 2025.",
  test: (c) => ({ ok: (c.data.series.sample?.at(-1)?.[0] ?? "") < "2025", evidence: `sample ends ${c.data.series.sample?.at(-1)?.[0] ?? "nowhere"}` }),
  fix: "Do the sample fix.",
};
const failing = () => {
  const data = good();
  data.series.sample = [["2025", 1]];
  return data;
};
const sampleResult = async (c: Ctx, snoozes = {}) => (await runAudit(c, snoozes, [sample]))[0];

// The tests below that name a real check belong to that check: change or delete them with it.
describe("the audit's checks", () => {
  it("find every claim they check in the page's current words", async () => {
    const results = await runAudit(ctx());
    expect(results.filter((r) => r.evidence.startsWith("claim text not found"))).toEqual([]);
  });

  it("all pass on data that matches the page's claims", async () => {
    const results = await runAudit(ctx());
    expect(results.filter((r) => r.status !== "PASS").map((r) => `${r.id}: ${r.evidence}`)).toEqual([]);
  });

  it("have unique ids", () => {
    expect(new Set(CHECKS.map((c) => c.id)).size).toBe(CHECKS.length);
  });

  it("flag UCDP once it has a figure since the fall", async () => {
    const data = good();
    data.series["ucdp-deaths"] = months("2000-01", "2025-06");
    expect((await statusOf(ctx({}, data), "ucdp-none-since-fall")).status).toBe("REVIEW");
  });

  it("flag the refugees note early in a year, before the mid-year count", async () => {
    expect((await statusOf(ctx({ today: new Date("2027-02-01") }), "refugees-current-year")).status).toBe("REVIEW");
  });

  it("flag a revised diesel price only beyond 10%", async () => {
    const near = good();
    near.series.diesel = months("2024-01", "2024-12", 150);
    expect((await statusOf(ctx({}, near), "diesel-market-2024")).status).toBe("PASS");
    const far = good();
    far.series.diesel = months("2024-01", "2024-12", 170);
    expect((await statusOf(ctx({}, far), "diesel-market-2024")).status).toBe("REVIEW");
  });

  it("flag new IMF GDP figures, but not an IMF that can't be reached", async () => {
    expect((await statusOf(ctx({ imfGdp: async () => ({ "2010": 60, "2025": 20 }) }), "imf-no-gdp-since-2010")).status).toBe("REVIEW");
    const down = await statusOf(ctx({ imfGdp: async () => Promise.reject(new Error("HTTP 403")) }), "imf-no-gdp-since-2010");
    expect(down.status).toBe("PASS");
    expect(down.evidence).toContain("not checked");
  });

  it("expect last year's edition only from the month it is due", async () => {
    const data = good();
    data.series.cpi = [["2025", 15]];
    expect((await statusOf(ctx({ today: new Date("2027-03-15") }, data), "edition-cpi")).status).toBe("PASS");
    expect((await statusOf(ctx({ today: new Date("2027-04-02") }, data), "edition-cpi")).status).toBe("REVIEW");
  });

  it("flag a feed only once it has failed for over a week", async () => {
    const data = good();
    data.feeds.unhcr = { ...ok, ok: false, stale: true, fetchedAt: "2026-12-05T20:40:00Z", error: "HTTP 429" };
    const once = await statusOf(ctx({}, data), "feeds-ok");
    expect(once.status).toBe("PASS");
    expect(once.evidence).toBe("failed this time only: unhcr: HTTP 429 (last good download 2026-12-05)");
    data.feeds.unhcr = { ...ok, ok: false, stale: true, fetchedAt: "2026-11-28T20:40:00Z", error: "HTTP 500" };
    expect(await statusOf(ctx({}, data), "feeds-ok")).toMatchObject({ status: "REVIEW", evidence: "unhcr: HTTP 500 (last good download 2026-11-28)" });
    data.feeds.unhcr = { ...ok, ok: false, stale: false, fetchedAt: null, error: "COMTRADE_KEY is not set" };
    expect((await statusOf(ctx({}, data), "feeds-ok")).status).toBe("REVIEW");
  });

  it("flag empty measures and overdue hand-entered entries", async () => {
    const data = good();
    data.series.cpi = [];
    const c = ctx({ curatedWarnings: ["series.cpi[0]: last checked 2026-08-01, over 90 days ago"] }, data);
    expect((await statusOf(c, "measures-have-figures")).evidence).toBe("no figures for cpi");
    expect((await statusOf(c, "curated-checked")).status).toBe("REVIEW");
  });

  it("flag a claim whose sentence was reworded", async () => {
    const check = { ...sample, anchors: [{ where: "x", get: () => "something else", text: "the old words", lang: "en" as const }] };
    const [r] = await runAudit(ctx(), {}, [check]);
    expect(r.status).toBe("REVIEW");
    expect(r.evidence).toContain("claim text not found in x");
  });
});

describe("snoozes", () => {
  const today = new Date("2026-12-06");
  it("hold a failing check until their date, then let it through", async () => {
    const snoozes = { sample: { until: "2026-12-20", reason: "owner rewording" } };
    expect((await sampleResult(ctx({}, good()), snoozes)).status).toBe("PASS");
    expect((await sampleResult(ctx({}, failing()), snoozes)).status).toBe("SNOOZED");
    expect((await sampleResult(ctx({ today: new Date("2026-12-21") }, failing()), snoozes)).status).toBe("REVIEW");
  });

  it("are checked: known id, a date within the limit, a reason", () => {
    const id = CHECKS[0].id;
    expect(checkSnoozes({ [id]: { until: new Date("2026-12-13"), reason: "RSF down" } }, today)).toEqual({
      snoozes: { [id]: { until: "2026-12-13", reason: "RSF down" } },
      errors: [],
    });
    const { errors } = checkSnoozes({ nope: { until: "2027-12-01", reason: "" }, [id]: { until: "soon", reason: "x" } }, today);
    expect(errors).toEqual([
      "nope: no check with that id",
      `nope: until is more than ${MAX_SNOOZE_DAYS} days away`,
      "nope: reason is required",
      `${id}: until must be a date, YYYY-MM-DD`,
    ]);
  });
});

describe("report", () => {
  it("lists each check, with what to do for the ones to review", async () => {
    const results = [...(await runAudit(ctx({}, failing()), {}, [sample])), ...(await runAudit(ctx({}, good()), {}, [{ ...sample, id: "other" }]))];
    const text = report(results);
    expect(text).toContain("REVIEW  sample: sample ends 2025\n        claim: The sample series ends before 2025.\n        fix:   Do the sample fix.");
    expect(text).toContain("PASS    other: sample ends nowhere");
    expect(text).toMatch(/1 pass, 1 to review, 0 snoozed$/);
  });
});
