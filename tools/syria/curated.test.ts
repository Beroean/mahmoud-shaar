import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { checkCurated, loadCurated } from "./curated";

const fig = (year: number, value: number, checked = "2026-11-01") => ({
  year,
  value,
  label: "Edition",
  label_ar: "الإصدار",
  source: "https://example.org/x",
  checked,
});
const ok = {
  series: { "fh-total": [fig(2024, 5), fig(2025, 10)], "rsf-rank": [fig(2024, 177)], cpi: [fig(2024, 12)] },
  events: [{ date: "2025-06-30", title: "A step", title_ar: "خطوة", source: "https://example.org/e", checked: "2026-11-01" }],
};
const today = new Date("2026-11-30");
/** No measure is curated at present, so the tests name some as if they were. */
const ids = new Set(["fh-total", "rsf-rank", "cpi"]);

describe("checkCurated", () => {
  it("turns figures into series with their sources, and sorts events", () => {
    const c = checkCurated({ ...ok, events: [...ok.events, { ...ok.events[0], date: "2025-01", title: "Earlier" }] }, today, ids);
    expect(c.errors).toEqual([]);
    expect(c.series["fh-total"]).toEqual([["2024", 5], ["2025", 10]]);
    expect(c.notes["fh-total"]["2025"]).toEqual({ label: "Edition", label_ar: "الإصدار", source: "https://example.org/x", checked: "2026-11-01" });
    expect(c.events.map((e) => e.title)).toEqual(["Earlier", "A step"]);
  });

  it("reads YAML dates as plain dates", () => {
    const c = checkCurated({ ...ok, events: [{ ...ok.events[0], date: new Date("2025-06-30"), checked: new Date("2026-11-01") }] }, today, ids);
    expect(c.errors).toEqual([]);
    expect(c.events[0]).toMatchObject({ date: "2025-06-30", checked: "2026-11-01" });
  });

  it("rejects malformed entries", () => {
    const bad = {
      series: {
        "fh-total": [{ year: "25", value: "ten", label: "", source: "http://insecure", checked: "soon" }],
        "rsf-rank": [fig(2024, 1), fig(2024, 2)],
        "made-up": [],
      },
      events: [{ date: "June 2025", title: "", source: "x", checked: "2026-11-01", detail: "Only English" }],
    };
    const errors = checkCurated(bad, today, ids).errors.join("\n");
    for (const msg of [
      "series.fh-total[0]: year",
      "series.fh-total[0]: value",
      "series.fh-total[0]: label",
      "series.fh-total[0]: source",
      "series.fh-total[0]: checked",
      "series.rsf-rank: a year appears twice",
      "series.made-up: no curated indicator",
      "series.cpi: missing",
      "events[0]: date",
      "events[0]: title",
      "events[0]: source",
      "events[0]: title_ar",
      "events[0]: detail and detail_ar",
      "series.fh-total[0]: label_ar",
    ])
      expect(errors).toContain(msg);
  });

  it("accepts no series at all, when no measure is curated", () => {
    expect(checkCurated({ series: {}, events: ok.events }, today, new Set()).errors).toEqual([]);
    expect(checkCurated({ events: ok.events }, today, new Set()).errors).toEqual([]);
    expect(checkCurated({ series: [], events: ok.events }, today, new Set()).errors).toEqual(["`series` must be a map of indicator id → figures"]);
  });

  it("warns, without failing, about entries not checked for 90 days", () => {
    const c = checkCurated({ ...ok, series: { ...ok.series, cpi: [fig(2024, 12, "2026-08-01")] } }, today, ids);
    expect(c.errors).toEqual([]);
    expect(c.warnings).toEqual(["series.cpi[0]: last checked 2026-08-01, over 90 days ago"]);
  });
});

describe("content/syria/curated.yaml", () => {
  it("is valid", () => {
    const c = loadCurated(resolve(import.meta.dirname, "../../content/syria/curated.yaml"), new Date("2026-11-30"));
    expect(c.errors).toEqual([]);
    expect(c.events.length).toBeGreaterThan(0);
  });
});
