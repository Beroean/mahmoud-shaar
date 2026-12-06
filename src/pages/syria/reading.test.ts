import { describe, expect, it } from "vitest";
import { INDICATORS_AR, SOURCES_AR, THEMES_AR } from "./ar";
import { arDigits, initialLang } from "./i18n";
import { INDICATORS, SOURCES, THEMES, type Indicator, formatValue } from "./indicators";
import { type Point, dateText, flatRuleText, readSince, sideText, tally } from "./reading";
import { STRINGS } from "./strings";
import { nextMonth } from "./time";

const ind = (id: string) => INDICATORS.find((x) => x.id === id)!;
const refugees = ind("refugees"); // yearly, lower is better, < 5% is little change
const returns = ind("returns"); // yearly flow: before = 2023, unfinished years left out
const deaths = ind("conflict-deaths"); // monthly, lower is better, < 10%
const dtm = ind("idps-dtm"); // monthly, no figure before the fall: first vs latest
const traffic = ind("internet-traffic"); // weekly, higher is better
const demos = ind("demonstrations"); // context

const monthly = (from: string, to: string, value: (m: string) => number): Point[] => {
  const out: Point[] = [];
  for (let d = from; d <= to; d = nextMonth(d)) out.push([d, value(d)]);
  return out;
};

describe("readSince, yearly", () => {
  it("reads the 2024 figure against the latest from 2025 on", () => {
    const pts: Point[] = [["2020", 6.7e6], ["2024", 6e6], ["2025", 4.9e6], ["2026", 5e6]];
    const r = readSince(refugees, pts, 2026);
    expect(r).toMatchObject({ verdict: "better", before: { value: 6e6, from: "2024" }, after: { value: 5e6, from: "2026" } });
  });

  it("uses the last figure before the fall when 2024 is missing", () => {
    expect(readSince(refugees, [["2022", 100], ["2025", 120]], 2026)).toMatchObject({ verdict: "worse", before: { from: "2022" } });
  });

  it("is early with no figure since the fall, and has no base with none before", () => {
    expect(readSince(refugees, [["2023", 1], ["2024", 2]], 2026).verdict).toBe("early");
    expect(readSince(refugees, [["2025", 1]], 2026).verdict).toBe("nobase");
    expect(readSince(refugees, [], 2026).verdict).toBe("early");
  });

  it("compares a flow with 2023 and leaves the unfinished year out", () => {
    const pts: Point[] = [["2023", 37_000], ["2024", 510_000], ["2025", 1.34e6], ["2026", 360_000]];
    const r = readSince(returns, pts, 2026);
    expect(r).toMatchObject({ verdict: "better", before: { from: "2023" }, after: { from: "2025", value: 1.34e6 } });
    // In 2027, 2026 is finished and counts.
    expect(readSince(returns, pts, 2027).after?.from).toBe("2026");
  });
});

describe("readSince, monthly and weekly", () => {
  it("averages the year before the fall against the latest three months", () => {
    const pts = monthly("2023-01", "2026-11", (d) => (d <= "2024-11" ? 500 : d >= "2026-09" ? 100 : 300));
    const r = readSince(deaths, pts, 2026);
    expect(r).toMatchObject({ verdict: "better", before: { value: 500, from: "2023-12", to: "2024-11", n: 12 } });
    expect(r.after).toMatchObject({ value: 100, from: "2026-09", to: "2026-11", n: 3 });
    expect(r.percent).toBe(-80);
  });

  it("leaves December 2024, the month of the fall, out of both sides", () => {
    const pts = monthly("2023-12", "2024-12", (d) => (d === "2024-12" ? 9999 : 100));
    expect(readSince(deaths, pts, 2026).verdict).toBe("early");
  });

  it("needs at least six months before the fall", () => {
    expect(readSince(deaths, monthly("2024-06", "2025-06", () => 100), 2026).verdict).toBe("flat");
    expect(readSince(deaths, monthly("2024-07", "2025-06", () => 100), 2026).verdict).toBe("nobase");
  });

  it("averages only the months inside the latest three, even with gaps", () => {
    const pts: Point[] = [...monthly("2023-12", "2024-11", () => 10), ["2026-01", 50], ["2026-09", 20], ["2026-11", 30]];
    expect(readSince(deaths, pts, 2026).after).toMatchObject({ value: 25, n: 2 });
  });

  it("compares the first count with the latest when there is no figure before the fall", () => {
    const r = readSince(dtm, [["2025-02", 7e6], ["2025-08", 6e6], ["2026-08", 5.7e6]], 2026);
    expect(r).toMatchObject({ verdict: "better", before: { from: "2025-02", n: 1 }, after: { from: "2026-08", n: 1 } });
  });

  it("uses twelve weeks for weekly figures", () => {
    const pts: Point[] = [];
    for (let t = Date.parse("2023-11-27"); t <= Date.parse("2026-11-23"); t += 7 * 86_400_000) {
      const d = new Date(t).toISOString().slice(0, 10);
      pts.push([d, d < "2024-12-08" ? 100 : 400]);
    }
    const r = readSince(traffic, pts, 2026);
    expect(r).toMatchObject({ verdict: "better", before: { value: 100 }, after: { value: 400, n: 12, to: "2026-11-23" } });
  });
});

describe("readSince, rules", () => {
  it("calls a change inside the indicator's rule little change", () => {
    expect(readSince(refugees, [["2024", 100], ["2025", 96]], 2026).verdict).toBe("flat");
    expect(readSince(refugees, [["2024", 100], ["2025", 95]], 2026).verdict).toBe("better");
    const wgi = ind("GOV_WGI_VA.SC"); // < 3 points
    expect(readSince(wgi, [["2024", 20], ["2025", 22.9]], 2026).verdict).toBe("flat");
    expect(readSince(wgi, [["2024", 20], ["2025", 17]], 2026).verdict).toBe("worse");
  });

  it("shows a context measure's change without reading it", () => {
    const pts = monthly("2023-12", "2026-11", (d) => (d < "2025" ? 100 : 300));
    expect(readSince(demos, pts, 2026)).toMatchObject({ verdict: "context", diff: 200 });
  });
});

describe("tally", () => {
  it("counts readings, leaves context out, and counts early and no-base as no reading", () => {
    expect(tally(["better", "worse", "worse", "flat", "context", "early", "nobase"])).toEqual({ better: 1, worse: 2, flat: 1, none: 2 });
  });
});

describe("text", () => {
  it("writes dates and sides in words", () => {
    expect(dateText("2025")).toBe("2025");
    expect(dateText("2025-03")).toBe("Mar 2025");
    expect(dateText("2025-03-07")).toBe("7 Mar 2025");
    expect(sideText({ value: 1, from: "2023-12", to: "2024-11", n: 12 })).toBe("Dec 2023 – Nov 2024 average");
    expect(sideText({ value: 1, from: "2024", to: "2024", n: 1 })).toBe("2024");
  });

  it("states each little-change rule", () => {
    expect(flatRuleText(refugees)).toBe('less than 5% of the "before" figure');
    expect(flatRuleText(ind("GOV_WGI_VA.SC"))).toBe("less than 3 points");
    expect(flatRuleText(ind("rsf-rank"))).toBe("less than 5 places");
    expect(flatRuleText(ind("SL.UEM.TOTL.ZS"))).toBe("less than 1 percentage point");
  });

  it("formats figures", () => {
    expect(formatValue(refugees, 5_014_619)).toBe("5.01M");
    expect(formatValue(ind("tr-exports"), 276_700_000)).toBe("$276.7M");
    expect(formatValue(ind("appeal-funded"), 43.2)).toBe("43%");
  });
});

describe("INDICATORS", () => {
  it("has unique ids, known themes, and a basis for every measure", () => {
    const ids = INDICATORS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    const themes = new Set<string>(THEMES.map((t) => t.key));
    for (const i of INDICATORS as Indicator[]) {
      expect(themes.has(i.theme), i.id).toBe(true);
      expect(i.basis.length, i.id).toBeGreaterThan(20);
    }
  });
});

describe("Arabic", () => {
  it("has Arabic words for every measure, theme and source, with a note exactly where English has one", () => {
    for (const i of INDICATORS) {
      const ar = INDICATORS_AR[i.id];
      expect(ar, i.id).toBeDefined();
      expect(ar.label && ar.unit && ar.basis, i.id).toBeTruthy();
      expect(!!ar.note, i.id).toBe(!!i.note);
    }
    expect(Object.keys(INDICATORS_AR).sort()).toEqual(INDICATORS.map((i) => i.id).sort());
    for (const t of THEMES) expect(THEMES_AR[t.key]).toBeTruthy();
    for (const k of Object.keys(SOURCES) as (keyof typeof SOURCES)[]) expect(SOURCES_AR[k].name).toBeTruthy();
  });

  // The weekly audit (tools/syria/audit.ts) lets Claude reword these sentences: this catches the
  // slips a splice leaves behind, in either language.
  it("spaces its sentences in both languages", () => {
    const prose = [
      ...INDICATORS.flatMap((i) => [i.basis, i.note ?? ""]),
      ...Object.values(INDICATORS_AR).flatMap((t) => [t.basis, t.note ?? ""]),
      ...(["en", "ar"] as const).flatMap((l) => [...STRINGS[l].method.map((m) => m.body), ...STRINGS[l].cannotTell]),
    ].filter(Boolean);
    for (const s of prose) {
      expect(s, s).not.toMatch(/[.;:،؛!?»)][A-Za-zء-ي]/);
      expect(s, s).not.toMatch(/ {2}| [.,;:،؛]|^\s|\s$/);
    }
  });

  it("writes dates with Levantine months and Arabic-Indic digits", () => {
    expect(dateText("2025", "ar")).toBe("٢٠٢٥");
    expect(dateText("2024-12", "ar")).toBe("كانون الأول ٢٠٢٤");
    expect(dateText("2026-08-24", "ar")).toBe("٢٤ آب ٢٠٢٦");
    expect(sideText({ value: 1, from: "2023-12", to: "2024-11", n: 12 }, "ar")).toBe("متوسط كانون الأول ٢٠٢٣ – تشرين الثاني ٢٠٢٤");
  });

  it("formats figures in Arabic", () => {
    expect(formatValue(ind("appeal-funded"), 43.2, "ar")).toBe("٤٣٪");
    // Intl puts a no-break space (code 160) before "مليون".
    const plain = (s: string) => s.split(String.fromCharCode(160)).join(" ");
    expect(plain(formatValue(ind("tr-exports"), 276_700_000, "ar"))).toBe("٢٧٦٫٧ مليون دولار");
    expect(plain(formatValue(refugees, 5_014_619, "ar"))).toBe("٥٫٠١ مليون");
  });

  it("states the little-change rule with the right Arabic plural", () => {
    expect(flatRuleText(refugees, "ar")).toBe("أقل من ٥٪ من رقم «قبل»");
    expect(flatRuleText(ind("GOV_WGI_VA.SC"), "ar")).toBe("أقل من ٣ نقاط");
    expect(flatRuleText(ind("SL.UEM.TOTL.ZS"), "ar")).toBe("أقل من ١ نقطة مئوية");
    expect(flatRuleText(ind("rsf-rank"), "ar")).toBe("أقل من ٥ مراتب");
  });

  it("picks the language from the URL, defaulting to English", () => {
    expect(initialLang("?lang=ar")).toBe("ar");
    expect(initialLang("?lang=en")).toBe("en");
    expect(initialLang("?lang=fr")).toBe("en");
    expect(arDigits("8 Dec 2024")).toBe("٨ Dec ٢٠٢٤");
  });
});
