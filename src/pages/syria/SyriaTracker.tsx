import { useEffect, useMemo, useState } from "react";
import { HomeLink, Overline, SiteLayout } from "../../components/SiteLayout";
import { ChevronIcon } from "../../components/icons";
import { INDICATORS_AR, SOURCES_AR, THEMES_AR } from "./ar";
import { Chart, Sparkline } from "./Chart";
import type { CuratedNote, FeedStatus, SyriaData } from "./data";
import { LOCALE, type Lang, applyLang, digits, initialLang } from "./i18n";
import { FALL, INDICATORS, SOURCES, THEMES, type FeedKey, type Indicator, type SourceKey, formatValue } from "./indicators";
import {
  BASE_FROM,
  BASE_TO,
  LATEST_MONTHS,
  LATEST_WEEKS,
  type Reading,
  type Tally,
  type Verdict,
  dateText,
  flatRuleText,
  readSince,
  sideText,
  tally,
} from "./reading";
import { STRINGS, type Strings } from "./strings";
import { CHART_FROM, shown } from "./time";

const date = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleDateString(LOCALE[lang], { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

/** A measure's words in the page's language. */
const words = (ind: Indicator, lang: Lang) => (lang === "ar" ? INDICATORS_AR[ind.id] : ind);
const sourceName = (k: SourceKey, lang: Lang) => (lang === "ar" ? SOURCES_AR[k] : SOURCES[k]);
const themeName = (k: (typeof THEMES)[number], lang: Lang) => (lang === "ar" ? THEMES_AR[k.key] : k.name);

// ─── Readings ─────────────────────────────────────────────────────────────────

/** The country profile's colours: better and worse always come with a shape and the word. */
const BETTER = "#199e70";
const WORSE = "#d95926";
const DIM = "rgba(232,228,220,0.3)";

const MARKS: Record<Verdict, { mark: string; color: string }> = {
  better: { mark: "●", color: BETTER },
  worse: { mark: "◆", color: WORSE },
  flat: { mark: "○", color: "rgba(232,228,220,0.55)" },
  context: { mark: "–", color: DIM },
  early: { mark: "–", color: DIM },
  nobase: { mark: "–", color: DIM },
};

function VerdictTag({ verdict, s }: { verdict: Verdict; s: Strings }) {
  const v = MARKS[verdict];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-paper/80">
      <span style={{ color: v.color }} aria-hidden>
        {v.mark}
      </span>
      {s.verdict[verdict]}
    </span>
  );
}

function changeText(ind: Indicator, r: Reading, lang: Lang): string {
  if (r.diff === null) return "";
  const s = STRINGS[lang];
  const sign = r.diff > 0 ? "+" : r.diff < 0 ? "−" : "";
  if ("points" in ind.flat || r.percent === null) {
    const d = Math.abs(r.diff);
    const n = d.toLocaleString(LOCALE[lang], { maximumFractionDigits: ind.digits });
    return `${sign}${n}${ind.unit.startsWith("rank") ? s.places(d) : s.pts(d)}`;
  }
  const p = Math.abs(r.percent);
  const n = p.toLocaleString(LOCALE[lang], { maximumFractionDigits: p < 10 ? 1 : 0 });
  return `${sign}${n}${lang === "ar" ? "٪" : "%"}`;
}

/** How the two sides were chosen, in words, for this measure. */
function ruleText(ind: Indicator, lang: Lang): string {
  const s = STRINGS[lang];
  if (ind.sinceFirst) return s.ruleSinceFirst;
  if (ind.freq === "year") return s.ruleYear(String(ind.lastYearBefore ?? 2024), !!ind.completeYearsOnly);
  const n =
    lang === "ar"
      ? ind.freq === "month"
        ? "آخر ثلاثة أشهر"
        : "آخر اثني عشر أسبوعاً"
      : ind.freq === "month"
        ? `${LATEST_MONTHS} months`
        : `${LATEST_WEEKS} weeks`;
  return s.rulePeriod(dateText(BASE_FROM, lang), dateText(BASE_TO, lang), ind.freq === "month", n);
}

// ─── One measure ──────────────────────────────────────────────────────────────

function Row({
  ind,
  points,
  r,
  notes,
  feed,
  lang,
}: {
  ind: Indicator;
  points: SyriaData["series"][string];
  r: Reading;
  notes?: Record<string, CuratedNote>;
  feed?: FeedStatus;
  lang: Lang;
}) {
  const [open, setOpen] = useState(false);
  const s = STRINGS[lang];
  const w = words(ind, lang);
  const fmt = (v: number) => formatValue(ind, v, lang);
  const src = sourceName(ind.source, lang);
  const url = SOURCES[ind.source].url;
  const visible = shown(points);
  const arrow = lang === "ar" ? "←" : "→";
  return (
    <li className="border-b border-paper/10 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full text-start px-4 py-3.5 hover:bg-paper/[0.03] transition-colors duration-150"
      >
        <span className="flex items-start justify-between gap-3">
          <span className="text-sm text-paper/90 leading-snug">
            {w.label}
            {ind.source === "curated" && (
              <span className="ms-2 align-middle text-[10px] tracking-widest uppercase text-gold/60 border border-gold/30 px-1 py-px">{s.handEntered}</span>
            )}
            {feed?.stale && (
              <span className="ms-2 align-middle text-[10px] tracking-widest uppercase text-paper/50 border border-paper/20 px-1 py-px">{s.notRefreshed}</span>
            )}
          </span>
          <span className="flex items-center gap-2 pt-0.5">
            <VerdictTag verdict={r.verdict} s={s} />
            <ChevronIcon className={`w-3.5 h-3.5 text-paper/30 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
          </span>
        </span>
        <span className="mt-2 flex items-center gap-3">
          <span dir="ltr" className="shrink-0">
            <Sparkline points={points} before={r.before} after={r.after} />
          </span>
          <span className="text-xs text-paper/50 leading-relaxed tabular-nums">
            {r.before && r.after ? (
              <>
                {fmt(r.before.value)} <span className="text-paper/30">({sideText(r.before, lang)})</span> {arrow}{" "}
                <span className="text-paper/90">{fmt(r.after.value)}</span> <span className="text-paper/30">({sideText(r.after, lang)})</span>
                <span className="block text-paper/40">{changeText(ind, r, lang)}</span>
              </>
            ) : r.after ? (
              <>
                <span className="text-paper/90">{fmt(r.after.value)}</span> <span className="text-paper/30">({sideText(r.after, lang)})</span>
              </>
            ) : r.before ? (
              <>
                {fmt(r.before.value)} <span className="text-paper/30">({sideText(r.before, lang)})</span>
              </>
            ) : (
              <span className="text-paper/30">{s.noFigures}</span>
            )}
          </span>
        </span>
      </button>

      {open && (
        <div className="px-4 pb-6 pt-1 space-y-5 text-xs text-paper/60 leading-relaxed">
          {visible.length > 1 && <Chart points={points} before={r.before} after={r.after} format={fmt} label={w.label} lang={lang} />}

          <Block title={s.howRead}>
            {ind.reading === "context" ? (
              <p>{w.basis}</p>
            ) : (
              <>
                <p>
                  {ind.reading === "higher" ? s.higherBetter : s.lowerBetter} {w.basis}
                </p>
                <p className="mt-2">
                  {ruleText(ind, lang)} {s.flatSentence(flatRuleText(ind, lang))}
                </p>
              </>
            )}
            <p className="mt-2 text-paper/80">
              {r.before && r.after ? (
                <>
                  {sideText(r.before, lang)}: {fmt(r.before.value)}. {sideText(r.after, lang)}: {fmt(r.after.value)} ({changeText(ind, r, lang)}).{" "}
                  {r.verdict !== "context" && (
                    <>
                      {s.readingLabel} <VerdictTag verdict={r.verdict} s={s} />.
                    </>
                  )}
                </>
              ) : r.verdict === "early" ? (
                s.noReadingEarly
              ) : (
                s.noReadingBase
              )}
            </p>
          </Block>

          {w.note && (
            <Block title={s.keepInMind}>
              <p>{w.note}</p>
            </Block>
          )}

          <Block title={s.source}>
            <p>
              {url ? (
                <a href={url} target="_blank" rel="noreferrer" className="text-gold/70 hover:text-gold underline">
                  {src.name}
                </a>
              ) : (
                src.name
              )}{" "}
              · {w.unit} · {src.licence}
            </p>
            {ind.history && (
              <p className="mt-1">
                {s.earlierYears}{" "}
                <a href={SOURCES[ind.history].url} target="_blank" rel="noreferrer" className="text-gold/70 hover:text-gold underline">
                  {sourceName(ind.history, lang).name}
                </a>{" "}
                · {sourceName(ind.history, lang).licence}
              </p>
            )}
            {feed && ind.source !== "curated" && (
              <p className="mt-1 text-paper/40">
                {feed.stale ? s.feedStale(feed.fetchedAt ? date(feed.fetchedAt, lang) : "—") : feed.fetchedAt ? s.feedFetched(date(feed.fetchedAt, lang)) : s.feedNone}
              </p>
            )}
          </Block>

          {points.length > 0 && (
            <details>
              <summary className="cursor-pointer text-xs tracking-widest uppercase text-gold/60 hover:text-gold">
                {notes ? s.everyFigureWithSource : s.everyFigureSince(digits(lang, CHART_FROM))} ({digits(lang, String(notes ? points.length : visible.length))})
              </summary>
              <table className="mt-3 tabular-nums">
                <thead>
                  <tr className="text-paper/30 uppercase tracking-widest">
                    <th className="text-start font-normal pe-8 pb-1">{s.colDate}</th>
                    <th className="text-end font-normal pb-1 pe-6">{s.colFigure}</th>
                    {notes && <th className="text-start font-normal pb-1">{s.colSource}</th>}
                  </tr>
                </thead>
                <tbody>
                  {[...(notes ? points : visible)].reverse().map(([d, v]) => (
                    <tr key={d}>
                      <td className="pe-8 text-paper/40">{dateText(d, lang)}</td>
                      <td className="text-end pe-6">{fmt(v)}</td>
                      {notes && (
                        <td>
                          {notes[d] && (
                            <a href={notes[d].source} target="_blank" rel="noreferrer" className="text-gold/70 hover:text-gold underline">
                              {lang === "ar" && notes[d].label_ar ? digits(lang, notes[d].label_ar) : notes[d].label}
                            </a>
                          )}
                          {notes[d] && <span className="text-paper/30"> · {s.checked(date(notes[d].checked, lang))}</span>}
                          {!notes[d] && ind.history && <span className="text-paper/40">{sourceName(ind.history, lang).name}</span>}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </div>
      )}
    </li>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-xs tracking-widest uppercase text-gold/60 mb-1">{title}</h3>
      {children}
    </section>
  );
}

// ─── The count ────────────────────────────────────────────────────────────────

const COUNTED: { key: keyof Tally; color: string; mark: string }[] = [
  { key: "better", color: BETTER, mark: "●" },
  { key: "worse", color: WORSE, mark: "◆" },
  { key: "flat", color: "rgba(232,228,220,0.45)", mark: "○" },
  { key: "none", color: "rgba(232,228,220,0.14)", mark: "–" },
];

const n = (lang: Lang, v: number) => v.toLocaleString(LOCALE[lang]);

function TallyBar({ t, lang }: { t: Tally; lang: Lang }) {
  const s = STRINGS[lang];
  const total = t.better + t.worse + t.flat + t.none;
  return (
    <div>
      <div className="flex gap-[2px] h-3" role="img" aria-label={COUNTED.map((c) => `${n(lang, t[c.key])} ${s.tally[c.key]}`).join("، ")}>
        {COUNTED.map((c) => t[c.key] > 0 && <div key={c.key} className="rounded-sm" style={{ background: c.color, width: `${(t[c.key] / total) * 100}%` }} />)}
      </div>
      <ul className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 text-start">
        {COUNTED.map((c) => (
          <li key={c.key}>
            <span className="block font-serif text-3xl text-paper tabular-nums">{n(lang, t[c.key])}</span>
            <span className="text-xs text-paper/50">
              <span style={{ color: c.key === "none" ? "rgba(232,228,220,0.4)" : c.color }} aria-hidden>
                {c.mark}
              </span>{" "}
              {s.tally[c.key]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const groupSummary = (t: Tally, lang: Lang) =>
  COUNTED.filter((c) => t[c.key] > 0)
    .map((c) => `${n(lang, t[c.key])} ${STRINGS[lang].tally[c.key]}`)
    .join(" · ");

// ─── Page ─────────────────────────────────────────────────────────────────────

const SCORED = INDICATORS.filter((i) => i.reading !== "context");

export default function SyriaTracker() {
  const [lang, setLang] = useState<Lang>(() => initialLang());
  const [data, setData] = useState<SyriaData | null>(null);
  const [failed, setFailed] = useState(false);
  const s = STRINGS[lang];

  useEffect(() => applyLang(lang, s.pageTitle), [lang, s.pageTitle]);

  useEffect(() => {
    fetch("/data/syria/data.json")
      .then((res) => {
        if (!res.ok) throw new Error(`Status ${res.status}`);
        return res.json() as Promise<SyriaData>;
      })
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  const year = data ? new Date(data.builtAt).getUTCFullYear() : new Date().getUTCFullYear();
  const readings = useMemo(() => {
    const map = new Map<string, Reading>();
    if (data) for (const ind of INDICATORS) map.set(ind.id, readSince(ind, data.series[ind.id] ?? [], year));
    return map;
  }, [data, year]);
  const total = tally(SCORED.map((i) => readings.get(i.id)?.verdict ?? "early"));
  const other: Lang = lang === "ar" ? "en" : "ar";

  return (
    <SiteLayout
      headerStart={<HomeLink label={s.home} />}
      headerEnd={
        <nav className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => setLang(other)}
            lang={other}
            aria-label={s.toggleLabel}
            className={`text-paper/60 hover:text-gold transition-colors duration-300 ${other === "ar" ? "font-naskh text-base" : "text-xs tracking-[0.3em] uppercase"}`}
          >
            {s.toggle}
          </button>
          <a href="/country/?c=SYR" className="hidden sm:inline text-xs tracking-[0.3em] uppercase text-paper/40 hover:text-gold transition-colors duration-300">
            {s.countryProfile}
          </a>
        </nav>
      }
    >
      <main className="relative z-10 mx-auto max-w-3xl px-4 sm:px-8 pt-14 pb-24">
        <div className="text-center">
          <div className="mb-6">
            <Overline center>{s.overline}</Overline>
          </div>
          <h1 className="font-serif text-[clamp(2rem,5vw,3.5rem)] leading-[1.2] mb-3">
            {s.titleA} <span className="italic text-gold">{s.titleB}</span>
          </h1>
          <p className="text-sm text-paper/40 mb-8 max-w-lg mx-auto leading-relaxed">{s.intro(INDICATORS.length)}</p>
        </div>

        <aside className="border-s-2 border-gold/50 bg-ink-1 px-4 py-4 mb-10 text-xs text-paper/60 leading-relaxed">
          <p>
            <strong className="text-paper/90 font-normal">{s.asideLead}</strong> {s.asideRest}
          </p>
          <p className="mt-2">
            {s.asideRule}{" "}
            <a href="#method" className="text-gold/70 hover:text-gold underline">
              {s.asideLink}
            </a>
          </p>
        </aside>

        {failed && <div className="border border-paper/20 bg-ink-1 px-6 py-4 text-sm text-paper/60 mb-8">{s.notBuilt}</div>}

        {!data && !failed && (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-gold/30 border-t-gold rounded-full animate-spin" />
          </div>
        )}

        {data && (
          <div className="animate-fade-in">
            <section className="mb-12">
              <h2 className="font-serif text-xl text-paper mb-6">{s.tallyHeading(SCORED.length)}</h2>
              <TallyBar t={total} lang={lang} />
              <p className="mt-5 text-xs text-paper/40 leading-relaxed">{s.tallyNote(INDICATORS.length - SCORED.length, date(data.builtAt, lang))}</p>
            </section>

            {THEMES.map((th) => {
              const rows = INDICATORS.filter((i) => i.theme === th.key);
              const t = tally(rows.map((i) => readings.get(i.id)!.verdict));
              return (
                <section key={th.key} className="mb-10">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-3">
                    <h2 className="text-xs tracking-[0.3em] uppercase text-gold">{themeName(th, lang)}</h2>
                    <span className="text-xs text-paper/40">{groupSummary(t, lang)}</span>
                  </div>
                  <ul className="border border-paper/10 bg-ink-1">
                    {rows.map((ind) => (
                      <Row
                        key={ind.id}
                        ind={ind}
                        points={data.series[ind.id] ?? []}
                        r={readings.get(ind.id)!}
                        notes={data.notes[ind.id]}
                        feed={data.feeds[SOURCES[ind.source].feed as FeedKey]}
                        lang={lang}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}

            <Timeline events={data.events} lang={lang} />
            <Freshness feeds={data.feeds} lang={lang} />
          </div>
        )}

        <Method lang={lang} />
      </main>
    </SiteLayout>
  );
}

// ─── Events ───────────────────────────────────────────────────────────────────

function Timeline({ events, lang }: { events: SyriaData["events"]; lang: Lang }) {
  const s = STRINGS[lang];
  return (
    <section className="mt-14 mb-10">
      <h2 className="font-serif text-2xl text-paper mb-2">{s.timelineHeading}</h2>
      <p className="text-xs text-paper/40 leading-relaxed mb-6">{s.timelineNote}</p>
      <ol className="relative border-s border-paper/15 ms-1.5 space-y-6">
        {events.map((e) => {
          // The build requires the Arabic; English stands in if an older data file lacks it.
          const title = lang === "ar" && e.title_ar ? digits(lang, e.title_ar) : e.title;
          const detail = lang === "ar" && e.detail_ar ? digits(lang, e.detail_ar) : e.detail;
          return (
            <li key={`${e.date}-${e.title}`} className="ps-5 relative">
              <span
                className={`absolute -start-[5px] top-1.5 w-[9px] h-[9px] rounded-full ${e.date.startsWith(FALL) ? "bg-gold" : "bg-paper/40"}`}
                aria-hidden
              />
              <p className="text-xs tracking-widest uppercase text-gold/70 tabular-nums">{dateText(e.date, lang)}</p>
              <h3 className="text-sm text-paper/90 mt-0.5">{title}</h3>
              {detail && <p className="text-xs text-paper/55 leading-relaxed mt-1">{detail}</p>}
              <p className="text-xs mt-1">
                <a href={e.source} target="_blank" rel="noreferrer" className="text-gold/60 hover:text-gold underline">
                  {s.eventSource}
                </a>
                <span className="text-paper/30"> · {s.checked(date(e.checked, lang))}</span>
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ─── Sources and freshness ────────────────────────────────────────────────────

function Freshness({ feeds, lang }: { feeds: SyriaData["feeds"]; lang: Lang }) {
  const s = STRINGS[lang];
  const keys = Object.keys(SOURCES) as SourceKey[];
  return (
    <section className="mt-14">
      <h2 className="font-serif text-2xl text-paper mb-2">{s.sourcesHeading}</h2>
      <p className="text-xs text-paper/40 leading-relaxed mb-4">{s.sourcesNote}</p>
      <ul className="border border-paper/10 bg-ink-1 text-xs">
        {keys.map((k) => {
          const src = sourceName(k, lang);
          const url = SOURCES[k].url;
          const f = feeds[SOURCES[k].feed as FeedKey];
          const status = !f
            ? s.statusNotInBuild
            : k === "curated"
              ? s.statusCurated
              : f.ok
                ? s.statusFetched(date(f.fetchedAt!, lang))
                : f.stale
                  ? s.statusStale(date(f.fetchedAt!, lang))
                  : f.configured
                    ? s.statusUnavailable
                    : s.statusNotConfigured;
          return (
            <li key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5 border-b border-paper/10 last:border-b-0">
              <span className="text-paper/80">
                {url ? (
                  <a href={url} target="_blank" rel="noreferrer" className="hover:text-gold underline decoration-paper/20">
                    {src.name}
                  </a>
                ) : (
                  src.name
                )}
                <span className="text-paper/30"> · {src.licence}</span>
              </span>
              <span className={f && !f.ok && k !== "curated" ? "text-[#d95926]" : "text-paper/40"}>{status}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ─── Method ───────────────────────────────────────────────────────────────────

function Method({ lang }: { lang: Lang }) {
  const s = STRINGS[lang];
  return (
    <section id="method" className="mt-16 border-t border-paper/10 pt-10 text-sm text-paper/60 leading-relaxed scroll-mt-6">
      <h2 className="font-serif text-2xl text-paper mb-6">{s.methodHeading}</h2>
      <div className="space-y-6">
        {s.method.map((m, i) => (
          <Step key={m.title} n={digits(lang, String(i + 1))} title={m.title}>
            {m.body}
          </Step>
        ))}
        <Step n={digits(lang, String(s.method.length + 1))} title={s.cannotTellTitle}>
          <ul className="list-disc ps-5 space-y-1.5">
            {s.cannotTell.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Step>
      </div>
    </section>
  );
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <span className="font-serif text-xl text-gold/60 w-5 shrink-0">{n}</span>
      <div className="min-w-0">
        <h3 className="text-paper/90 mb-1">{title}</h3>
        <div>{children}</div>
      </div>
    </div>
  );
}
