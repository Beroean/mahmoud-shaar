/** The shape of public/data/syria/data.json, written by tools/syria/build.ts and read by the page. */
import type { FeedKey } from "./indicators";
import type { Point } from "./reading";

export interface FeedStatus {
  /** False when the feed needs a key the build didn't have. */
  configured: boolean;
  /** This build fetched it successfully. */
  ok: boolean;
  /** When the figures shown were fetched (this build, or an earlier one if `stale`). */
  fetchedAt: string | null;
  /** This build's fetch failed or wasn't configured, and an earlier build's figures are shown. */
  stale: boolean;
  error?: string;
}

/** A hand-entered figure's publisher, shown beside it. */
export interface CuratedNote {
  /** What the figure is, e.g. "Freedom in the World 2026". */
  label: string;
  label_ar: string;
  source: string;
  checked: string;
}

export interface CuratedEvent {
  /** "YYYY-MM-DD", or "YYYY-MM" when sources disagree on the day. */
  date: string;
  title: string;
  title_ar: string;
  detail?: string;
  detail_ar?: string;
  source: string;
  checked: string;
}

export interface SyriaData {
  builtAt: string;
  feeds: Record<FeedKey, FeedStatus>;
  /** Indicator id → figures, oldest first. */
  series: Record<string, Point[]>;
  /** Indicator id → date → where a hand-entered figure comes from. */
  notes: Record<string, Record<string, CuratedNote>>;
  events: CuratedEvent[];
}
