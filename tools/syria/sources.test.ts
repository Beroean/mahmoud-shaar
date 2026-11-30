import { describe, expect, it } from "vitest";
import { scrub } from "./http";
import { overlay, rebase, toPoints } from "./series";
import { parseUcdp } from "./sources/ucdp";
import { months, parseComtrade } from "./sources/comtrade";
import { parseDtm } from "./sources/dtm";
import { parseConflict, parseFunding, parseNeeds } from "./sources/hapi";
import { parseOwid, sumByYear } from "./sources/owid";
import { splice, toWeekly, windows } from "./sources/radar";
import { parseUnhcr } from "./sources/unhcr";
import { STAPLES, parseWfp } from "./sources/wfp";
import { fromCountryFile } from "./sources/worldbank";

describe("series helpers", () => {
  it("sorts, rounds and drops missing figures", () => {
    expect(toPoints({ "2025": 2.1234567, "2024": 1, "2023": NaN })).toEqual([["2024", 1], ["2025", 2.12346]]);
  });
  it("rebases on the year before the fall", () => {
    expect(rebase([["2023-11", 1], ["2023-12", 2], ["2024-11", 4], ["2025-06", 6]])).toEqual([
      ["2023-11", 33.3333],
      ["2023-12", 66.6667],
      ["2024-11", 133.333],
      ["2025-06", 200],
    ]);
    expect(rebase([["2025-01", 1]])).toEqual([]);
  });
});

describe("scrub", () => {
  it("replaces keys in messages", () => {
    expect(scrub("bad key abc123 here", { COMTRADE_KEY: "abc123" })).toBe("bad key <COMTRADE_KEY> here");
    expect(scrub("nothing", {})).toBe("nothing");
  });
});

describe("UNHCR", () => {
  it("takes refugees, displaced and returns per year", () => {
    const pop = { items: [{ year: 2024, refugees: 5952174, idps: "7408909" }, { year: 2025, refugees: 4865764, idps: "-" }] };
    const sol = { items: [{ year: 2024, returned_refugees: 512718 }, { year: 2025, returned_refugees: "1341148" }, { year: 2010, returned_refugees: "-" }] };
    expect(parseUnhcr(pop, sol)).toEqual({
      refugees: [["2024", 5952174], ["2025", 4865764]],
      idps: [["2024", 7408909]],
      returns: [["2024", 512718], ["2025", 1341148]],
    });
  });
});

describe("HDX HAPI", () => {
  const head = "location_code,admin_level,admin2_code,event_type,events,fatalities,reference_period_start";
  it("sums ACLED districts into national monthly totals", () => {
    const csv = [
      head,
      "SYR,2,SY01,political_violence,10,4,2025-01-01",
      "SYR,2,SY02,political_violence,5,,2025-01-01",
      "SYR,2,SY01,civilian_targeting,3,2,2025-01-01",
      "SYR,2,SY01,demonstration,7,,2025-02-01",
      "LBN,2,LB01,political_violence,99,99,2025-01-01",
    ].join("\n");
    expect(parseConflict(csv)).toEqual({
      "conflict-deaths": [["2025-01", 4]],
      "civilian-deaths": [["2025-01", 2]],
      "conflict-events": [["2025-01", 15]],
      demonstrations: [["2025-02", 7]],
    });
  });

  it("takes the largest appeal each year and skips 'Other' and unspecified funding", () => {
    const csv = [
      "location_code,appeal_code,appeal_type,requirements_usd,funding_usd,reference_period_start",
      "SYR,HSYR24,Humanitarian response plan,4000,1520,2024-01-01",
      "SYR,OSYR24,Other,100,25,2024-10-01",
      "SYR,FSYR23,Flash appeal,400,414,2023-02-13",
      "SYR,HSYR23,Humanitarian response plan,5000,2000,2023-01-01",
      "SYR,Not specified,None,None,999,2022-01-01",
    ].join("\n");
    expect(parseFunding(csv)).toEqual({ "appeal-funded": [["2023", 40], ["2024", 38]] });
  });

  it("takes national intersectoral people in need", () => {
    const csv = [
      "location_code,admin_level,sector_code,category,population_status,population,reference_period_start",
      "SYR,0,Intersectoral,,INN,16500000,2026-01-01",
      "SYR,0,Intersectoral,Female,INN,8400000,2024-01-01",
      "SYR,0,Intersectoral,total,INN,16661471,2024-01-01",
      "SYR,0,Intersectoral,,TGT,10300000,2026-01-01",
      "SYR,1,Intersectoral,,INN,100,2026-01-01",
      "SYR,0,EDU,,INN,7000000,2026-01-01",
    ].join("\n");
    expect(parseNeeds(csv)).toEqual({ "people-in-need": [["2024", 16661471], ["2026", 16500000]] });
  });
});

describe("WFP", () => {
  const head = "date,market,commodity,unit,pricetype,currency,price,usdprice";
  /** Every staple at `price` in two markets in a month, plus wage and diesel. */
  const month = (m: string, price: number, wage: number) =>
    [
      ...STAPLES.flatMap(([c, u]) => [`${m}-15,A,"${c}",${u},Retail,SYP,${price},${price / 130}`, `${m}-15,B,"${c}",${u},Retail,SYP,${price},${price / 130}`]),
      `${m}-15,A,Wage (non-qualified labour),Day,Retail,SYP,${wage},${wage / 130}`,
      `${m}-15,A,"Fuel (diesel, transport, parallel market)",L,Retail,SYP,150,1.15`,
      `${m}-15,A,"Fuel (diesel)",L,Retail,SYP,20,0.15`,
      `${m}-15,A,Rice,KG,Wholesale,SYP,1,0.01`,
    ].join("\n");
  const base = ["2023-12", "2024-01", "2024-02", "2024-03", "2024-04", "2024-05", "2024-06", "2024-07", "2024-08", "2024-09", "2024-10", "2024-11"];
  const csv = [head, ...base.map((m) => month(m, 10, 300)), month("2026-10", 12, 900)].join("\n");
  const s = parseWfp(csv);

  it("indexes staples to 100 over the year before the fall", () => {
    expect(s["food-prices"].find(([d]) => d === "2024-06")).toEqual(["2024-06", 100]);
    expect(s["food-prices"].at(-1)).toEqual(["2026-10", 120]);
  });
  it("divides the wage by the food index", () => {
    expect(s["real-wage"].at(-1)).toEqual(["2026-10", 250]);
  });
  it("uses the market diesel price, not the subsidised one", () => {
    expect(s.diesel.at(-1)).toEqual(["2026-10", 150]);
  });
  it("derives the market exchange rate from WFP's two prices", () => {
    expect(s["syp-usd"].at(-1)).toEqual(["2026-10", 130]);
  });
  it("skips months with too few staples priced", () => {
    const thin = [head, ...base.map((m) => month(m, 10, 300)), `2026-11-15,A,Rice,KG,Retail,SYP,20,0.15`].join("\n");
    expect(parseWfp(thin)["food-prices"].some(([d]) => d === "2026-11")).toBe(false);
  });
});

describe("DTM", () => {
  it("sums national baseline rows per round, keeps the later round in a month, and skips emergency tracking", () => {
    const csv = [
      "admin0Pcode,adminLevel,assessmentType,numPresentIdpInd,reportingDate",
      "SYR,0,BA,100,2025-02-28T00:00:00",
      "SYR,0,BA,50,2025-02-28T00:00:00",
      "SYR,1,BA,999,2025-02-28T00:00:00",
      "SYR,0,ETT,7,2025-02-28T00:00:00",
      "SYR,0,BA,140,2025-03-10T00:00:00",
      "SYR,0,BA,130,2025-03-31T00:00:00",
      "SYR,0,ETT,5,2025-04-07T00:00:00",
    ].join("\n");
    expect(parseDtm(csv)).toEqual({ "idps-dtm": [["2025-02", 150], ["2025-03", 130]] });
  });
});

describe("Comtrade", () => {
  it("lists months from January 2000", () => {
    expect(months(new Date("2000-03-15"))).toEqual(["200001", "200002", "200003"]);
    expect(months(new Date("2026-11-30"))).toHaveLength(26 * 12 + 11);
  });
  it("splits exports and imports by month", () => {
    expect(
      parseComtrade([
        { period: "202601", flowCode: "X", primaryValue: 354e6 },
        { period: 202601, flowCode: "M", primaryValue: 13e6 },
      ]),
    ).toEqual({ "tr-exports": [["2026-01", 354e6]], "tr-imports": [["2026-01", 13e6]] });
  });
});

describe("Cloudflare Radar", () => {
  it("covers the span in overlapping windows of under a year", () => {
    const w = windows(new Date("2026-11-30"));
    expect(w[0][0]).toBe("2022-01-01");
    expect(w.at(-1)![1]).toBe("2026-11-30");
    for (let i = 1; i < w.length; i++) expect(w[i][0] < w[i - 1][1]).toBe(true);
    for (const [a, b] of w) expect((Date.parse(b) - Date.parse(a)) / 86_400_000).toBeLessThanOrEqual(360);
  });

  it("joins windows by the ratio over their shared weeks", () => {
    const a: [string, number][] = [["2024-01-01", 0.5], ["2024-01-08", 1]];
    const b: [string, number][] = [["2024-01-08", 0.25], ["2024-01-15", 1]];
    expect(splice([a, b])).toEqual([["2024-01-01", 0.5], ["2024-01-08", 1], ["2024-01-15", 4]]);
    expect(() => splice([a, [["2025-01-01", 1]]])).toThrow();
  });

  it("drops the last, partial week", () => {
    const r = { result: { serie_0: { timestamps: ["2026-11-09T00:00:00Z", "2026-11-16T00:00:00Z", "2026-11-23T00:00:00Z"], values: ["0.5", "0.6", "0.2"] } } };
    expect(toWeekly(r, "2026-11-25")).toEqual([["2026-11-09", 0.5], ["2026-11-16", 0.6]]);
  });
});

describe("OWID", () => {
  it("takes Syria's rows", () => {
    const csv = "Entity,Code,Year,Electoral democracy index,World region according to OWID\nSyria,SYR,2024,0.143,Asia\nSyria,SYR,2025,0.128,Asia\nLebanon,LBN,2025,0.4,Asia";
    expect(parseOwid(csv)).toEqual([["2024", 0.143], ["2025", 0.128]]);
  });
  it("adds Freedom House's two scores into its total, for years with both", () => {
    expect(sumByYear([[["2002", 1], ["2024", -3], ["2025", -2]], [["2003", 6], ["2024", 8], ["2025", 12]]])).toEqual([["2024", 5], ["2025", 10]]);
  });
  it("puts hand-entered figures on top of a feed's history", () => {
    expect(overlay([["2023", 13], ["2024", 11]], [["2024", 12], ["2025", 15]])).toEqual([["2023", 13], ["2024", 12], ["2025", 15]]);
  });
});

describe("UCDP", () => {
  it("sums best estimates by month from 2000, counting months without events as 0", () => {
    const csv = [
      "year,country,iso3,date_start,date_end,best",
      "2001,Syria,SYR,2001-02-03 00:00:00.000,2001-02-03 00:00:00.000,5",
      "2001,Syria,SYR,2001-02-20 00:00:00.000,2001-02-21 00:00:00.000,2",
      "2001,Lebanon,LBN,2001-03-01 00:00:00.000,2001-03-01 00:00:00.000,99",
    ].join("\n");
    const s = parseUcdp(csv)["ucdp-deaths"];
    expect(s).toHaveLength(24);
    expect(s[0]).toEqual(["2000-01", 0]);
    expect(s.find(([d]) => d === "2001-02")).toEqual(["2001-02", 7]);
    expect(s.at(-1)).toEqual(["2001-12", 0]);
  });

  it("spreads a report covering several months evenly over them", () => {
    const csv = ["year,iso3,date_start,date_end,best", "2001,SYR,2001-03-01,2001-05-31,300"].join("\n");
    const s = new Map(parseUcdp(csv)["ucdp-deaths"]);
    expect([s.get("2001-02"), s.get("2001-03"), s.get("2001-04"), s.get("2001-05"), s.get("2001-06")]).toEqual([0, 100, 100, 100, 0]);
  });
});

describe("World Bank", () => {
  it("copies the country file's figures for the tracker's World Bank measures", () => {
    const s = fromCountryFile({ "SP.POP.TOTL": [[2024, 24.6e6], [2025, 25.6e6]], "SH.DYN.MORT": [[2024, 20]] });
    expect(s["SP.POP.TOTL"]).toEqual([["2024", 24.6e6], ["2025", 25.6e6]]);
    expect(s["GOV_WGI_VA.SC"]).toEqual([]);
    expect(s).not.toHaveProperty("SH.DYN.MORT");
  });
});
