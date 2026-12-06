/**
 * Loads and checks content/syria/curated.yaml: the figures and events that have no data feed and
 * are entered by hand, each with its publisher and the date someone last checked it. The build
 * fails on a malformed entry and warns (without failing) when an entry hasn't been checked for
 * STALE_DAYS.
 */
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { INDICATORS } from "../../src/pages/syria/indicators";
import type { CuratedEvent, CuratedNote } from "../../src/pages/syria/data";
import type { Point } from "../../src/pages/syria/reading";
import type { SeriesMap } from "./series";

export const STALE_DAYS = 90;

export interface Curated {
  series: SeriesMap;
  notes: Record<string, Record<string, CuratedNote>>;
  events: CuratedEvent[];
  errors: string[];
  warnings: string[];
}

const isDate = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const isUrl = (s: unknown) => typeof s === "string" && /^https:\/\/\S+$/.test(s);
/** YAML reads an unquoted 2025-01-01 as a Date; keep dates as plain strings either way. */
const str = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v === undefined || v === null ? v : String(v));

/** The ids of the measures whose source is "curated" (none at present: every measure has a feed). */
export const CURATED_IDS: ReadonlySet<string> = new Set(INDICATORS.filter((i) => i.source === "curated").map((i) => i.id));

export function checkCurated(doc: unknown, today: Date, curatedIds: ReadonlySet<string> = CURATED_IDS): Curated {
  const out: Curated = { series: {}, notes: {}, events: [], errors: [], warnings: [] };
  const err = (m: string) => out.errors.push(m);
  const d = (doc ?? {}) as { series?: unknown; events?: unknown };
  const checkAge = (where: string, checked: string) => {
    const age = (today.getTime() - Date.parse(checked)) / 86_400_000;
    if (age > STALE_DAYS) out.warnings.push(`${where}: last checked ${checked}, over ${STALE_DAYS} days ago`);
  };

  if (d.series !== undefined && d.series !== null && (typeof d.series !== "object" || Array.isArray(d.series)))
    err("`series` must be a map of indicator id → figures");
  for (const [id, entries] of Object.entries((d.series ?? {}) as Record<string, unknown>)) {
    if (!curatedIds.has(id)) err(`series.${id}: no curated indicator with that id in src/pages/syria/indicators.ts`);
    if (!Array.isArray(entries)) {
      err(`series.${id}: must be a list`);
      continue;
    }
    const points: Point[] = [];
    out.notes[id] = {};
    for (const [i, raw] of entries.entries()) {
      const e = raw as Record<string, unknown>;
      const where = `series.${id}[${i}]`;
      const year = str(e.year);
      const checked = str(e.checked);
      if (typeof year !== "string" || !/^\d{4}$/.test(year)) err(`${where}: year must be a four-digit year`);
      if (typeof e.value !== "number" || !Number.isFinite(e.value)) err(`${where}: value must be a number`);
      if (typeof e.label !== "string" || !e.label.trim()) err(`${where}: label is required (e.g. the edition)`);
      if (typeof e.label_ar !== "string" || !e.label_ar.trim()) err(`${where}: label_ar (the label in Arabic) is required`);
      if (!isUrl(e.source)) err(`${where}: source must be an https URL`);
      if (!isDate(checked)) err(`${where}: checked must be a date, YYYY-MM-DD`);
      else checkAge(where, checked as string);
      if (typeof year === "string" && typeof e.value === "number") {
        points.push([year, e.value]);
        out.notes[id][year] = { label: String(e.label), label_ar: String(e.label_ar), source: String(e.source), checked: String(checked) };
      }
    }
    points.sort(([a], [b]) => (a < b ? -1 : 1));
    if (new Set(points.map(([y]) => y)).size !== points.length) err(`series.${id}: a year appears twice`);
    out.series[id] = points;
  }
  for (const id of curatedIds) if (!(id in out.series)) err(`series.${id}: missing (the indicator is curated)`);

  if (!Array.isArray(d.events)) err("`events` must be a list");
  for (const [i, raw] of ((d.events ?? []) as unknown[]).entries()) {
    const e = raw as Record<string, unknown>;
    const where = `events[${i}]`;
    const date = str(e.date);
    const checked = str(e.checked);
    if (typeof date !== "string" || !/^\d{4}-\d{2}(-\d{2})?$/.test(date)) err(`${where}: date must be YYYY-MM-DD (or YYYY-MM)`);
    if (typeof e.title !== "string" || !e.title.trim()) err(`${where}: title is required`);
    if (typeof e.title_ar !== "string" || !e.title_ar.trim()) err(`${where}: title_ar (the title in Arabic) is required`);
    if (e.detail !== undefined && typeof e.detail !== "string") err(`${where}: detail must be text`);
    if ((e.detail === undefined) !== (e.detail_ar === undefined) || (e.detail_ar !== undefined && typeof e.detail_ar !== "string"))
      err(`${where}: detail and detail_ar (the detail in Arabic) go together`);
    if (!isUrl(e.source)) err(`${where}: source must be an https URL`);
    if (!isDate(checked)) err(`${where}: checked must be a date, YYYY-MM-DD`);
    else checkAge(`${where} (${String(e.title)})`, checked as string);
    out.events.push({
      date: String(date),
      title: String(e.title),
      title_ar: String(e.title_ar),
      ...(typeof e.detail === "string" ? { detail: e.detail.trim() } : {}),
      ...(typeof e.detail_ar === "string" ? { detail_ar: e.detail_ar.trim() } : {}),
      source: String(e.source),
      checked: String(checked),
    });
  }
  out.events.sort((a, b) => (a.date < b.date ? -1 : 1));
  return out;
}

export function loadCurated(path: string, today = new Date()): Curated {
  return checkCurated(parse(readFileSync(path, "utf8")), today);
}
