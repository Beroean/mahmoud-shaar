import { useEffect, useRef, useState } from "react";
import { FALL } from "./indicators";
import type { Lang } from "./i18n";
import { type Point, type Side, dateText } from "./reading";
import { STRINGS } from "./strings";
import { shown, toTime } from "./time";

const INK = "rgba(232,228,220,";
const GOLD = "#c9a96e";

/** The span a side covers, widened to whole periods, so a one-month average still has width. */
function span(s: Side): [number, number] {
  const end = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    if (!m) return Date.UTC(y + 1, 0, 1);
    if (!day) return Date.UTC(y, m, 1);
    return Date.UTC(y, m - 1, day + 7);
  };
  const start = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return !m ? Date.UTC(y, 0, 1) : !day ? Date.UTC(y, m - 1, 1) : Date.UTC(y, m - 1, day);
  };
  return [start(s.from), end(s.to)];
}

function extent(points: Point[], sides: (Side | null)[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of [...points.map(([, v]) => v), ...sides.flatMap((s) => (s ? [s.value] : []))]) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
  // Counts, prices and indices never go below 0, so neither does the axis.
  return [lo >= 0 ? Math.max(0, lo - pad) : lo - pad, hi + pad];
}

const line = (pts: Point[], x: (t: number) => number, y: (v: number) => number) =>
  "M" + pts.map(([d, v]) => `${x(toTime(d)).toFixed(1)} ${y(v).toFixed(1)}`).join("L");

/** A measure since 2015, thumb-sized: the line, the fall marked, the two compared levels in gold. */
export function Sparkline({ points, before, after }: { points: Point[]; before: Side | null; after: Side | null }) {
  const W = 112;
  const H = 30;
  const pts = shown(points);
  if (pts.length < 2) return <svg width={W} height={H} aria-hidden className="shrink-0" />;
  const [lo, hi] = extent(pts, [before, after]);
  const t0 = toTime(pts[0][0]);
  const t1 = Math.max(toTime(pts[pts.length - 1][0]), toTime(FALL));
  const x = (t: number) => 3 + ((t - t0) / (t1 - t0 || 1)) * (W - 6);
  const y = (v: number) => H - 3 - ((v - lo) / (hi - lo)) * (H - 6);
  const fall = x(toTime(FALL));
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden className="shrink-0">
      {fall > 3 && <line x1={fall} x2={fall} y1={0} y2={H} stroke="rgba(201,169,110,0.35)" strokeDasharray="2 2" />}
      <path d={line(pts, x, y)} fill="none" stroke={`${INK}0.6)`} strokeWidth={1.5} strokeLinejoin="round" />
      {[before, after].map((s, i) => {
        if (!s) return null;
        const [a, b] = span(s);
        return <line key={i} x1={Math.max(x(a), 1)} x2={Math.min(x(b), W - 1)} y1={y(s.value)} y2={y(s.value)} stroke={GOLD} strokeWidth={2.5} />;
      })}
    </svg>
  );
}

/**
 * The measure since 2000 at reading size, always drawn left to right (time runs that way in both
 * languages). The fall is a dashed line; the "before" and "since"
 * figures the reading compares are gold bars over the dates they cover. Touch or hover to read any
 * figure.
 */
export function Chart({
  points,
  before,
  after,
  format,
  label,
  lang,
}: {
  points: Point[];
  before: Side | null;
  after: Side | null;
  format: (v: number) => string;
  label: string;
  lang: Lang;
}) {
  const s = STRINGS[lang];
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pts = shown(points);
  const H = 200;
  const L = 8;
  const R = 8;
  const T = 14;
  const B = 22;
  const [lo, hi] = extent(pts, [before, after]);
  const t0 = toTime(pts[0][0]);
  const t1 = Math.max(toTime(pts[pts.length - 1][0]), toTime(FALL));
  const x = (t: number) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (v: number) => H - B - ((v - lo) / (hi - lo)) * (H - T - B);
  const cur = at !== null ? pts[at] : pts[pts.length - 1];
  const fall = x(toTime(FALL));

  const onMove = (e: React.PointerEvent) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    pts.forEach(([d], i) => {
      if (Math.abs(x(toTime(d)) - px) < Math.abs(x(toTime(pts[best][0])) - px)) best = i;
    });
    setAt(best);
  };

  return (
    <div ref={box}>
      <p className="text-xs text-paper/50 mb-2 tabular-nums" aria-live="polite">
        <span className="text-gold">{dateText(cur[0], lang)}</span> · <span className="text-paper">{format(cur[1])}</span>
        {at === null && <span className="text-paper/30"> · {s.touchChart}</span>}
      </p>
      {W > 0 && (
        <svg
          width={W}
          height={H}
          role="img"
          aria-label={s.chartAria(label, dateText(pts[0][0], lang), dateText(pts[pts.length - 1][0], lang))}
          style={{ direction: "ltr" }}
          className="touch-pan-y select-none"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setAt(null)}
        >
          {[hi, lo].map((v, i) => (
            <g key={i}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={`${INK}0.07)`} />
              <text x={L} y={y(v) + (i ? -4 : 12)} fontSize={10} fill={`${INK}0.35)`}>
                {format(v)}
              </text>
            </g>
          ))}
          <line x1={fall} x2={fall} y1={T - 6} y2={H - B} stroke="rgba(201,169,110,0.45)" strokeDasharray="3 3" />
          <text
            x={fall > W - 80 ? fall - 4 : fall + 4}
            y={T - 2}
            fontSize={10}
            fill="rgba(201,169,110,0.7)"
            textAnchor={fall > W - 80 ? "end" : "start"}
          >
            {s.chartFall}
          </text>
          <text x={L} y={H - 6} fontSize={10} fill={`${INK}0.4)`}>
            {dateText(pts[0][0].slice(0, 7), lang)}
          </text>
          <text x={W - R} y={H - 6} fontSize={10} fill={`${INK}0.4)`} textAnchor="end">
            {dateText(pts[pts.length - 1][0].slice(0, 7), lang)}
          </text>
          <path d={line(pts, x, y)} fill="none" stroke={`${INK}0.55)`} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {pts.length < 12 && pts.map(([d, v]) => <circle key={d} cx={x(toTime(d))} cy={y(v)} r={2.5} fill={`${INK}0.7)`} />)}
          {[before, after].map((s, i) => {
            if (!s) return null;
            const [a, b] = span(s);
            return (
              <line
                key={i}
                x1={Math.max(x(a), L)}
                x2={Math.min(x(b), W - R)}
                y1={y(s.value)}
                y2={y(s.value)}
                stroke={GOLD}
                strokeWidth={4}
                strokeLinecap="round"
              />
            );
          })}
          {at !== null && (
            <g>
              <line x1={x(toTime(pts[at][0]))} x2={x(toTime(pts[at][0]))} y1={T} y2={H - B} stroke="rgba(201,169,110,0.5)" />
              <circle cx={x(toTime(pts[at][0]))} cy={y(pts[at][1])} r={5} fill="#e8e4dc" stroke="#0d0d0d" strokeWidth={2} />
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
