/**
 * Adapted from Kokonut UI "Metric Card" (https://kokonutui.com, MIT, @dorianbaffier, v2.0.0).
 * A KPI with its daily line against the previous period (dashed). Hover or arrow keys read a day,
 * drag or Shift+arrows read a range, the period pill switches 7/30/90 days and the line morphs.
 * Changes: real data only (no demo), kit tokens instead of zinc, "better" coloured by the metric's
 * direction (fewer tickets is good), labels passed in for Arabic/English, the chart kept left-to-right
 * (time runs left to right in both languages), the breakdown only when there is more than one part.
 */
import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/cn";

const W = 400;
const H = 120;
const PAD_Y = 10;
const SAMPLES = 90;
const MORPH_MS = 420;
const DIGIT = /\d/;
const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
const SWATCHES = ["bg-[var(--text)]", "bg-[var(--text-muted)]", "bg-[var(--line)]", "bg-[var(--line-strong)]"];

export interface MetricPoint {
  /** YYYY-MM-DD */
  date: string;
  /** One value per segment, in the order of `segments`. */
  parts: number[];
}

export type MetricCardLabels = {
  /** "vs previous {n} days" */
  previousDays: (days: number) => string;
  /** "{from} – {to} vs prior {n} days" */
  rangeVs: (from: string, to: string, days: number) => string;
  /** "{day} vs {twin}" */
  dayVs: (day: string, twin: string) => string;
  previousPeriod: string;
  /** Shown instead of a percentage when the previous period was zero, e.g. "new". */
  fromZero?: string;
  clear: string;
  /** Period pill text, e.g. "30D" or "30 يومًا". */
  period: (days: number) => string;
  /** Screen-reader description of the chart. */
  chart: (label: string, days: number) => string;
};

export interface MetricCardProps {
  label: string;
  /** Names of the parts that add up to the metric (one part = no breakdown). */
  segments: string[];
  /** Daily values, oldest first: twice the longest period, so each period has one to compare with. */
  data: MetricPoint[];
  periods?: number[];
  defaultPeriod?: number;
  format?: "currency" | "number";
  currency?: string;
  /** Whether a higher value is good (`up`) or bad (`down`): picks the colour of the change. */
  direction?: "up" | "down";
  /** BCP-47 locale for dates (numbers stay in Latin digits). */
  locale?: string;
  labels: MetricCardLabels;
  className?: string;
}

type Span = { lo: number; hi: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);

function resample(values: number[], count: number) {
  if (values.length === 0) return new Array<number>(count).fill(0);
  if (values.length === 1) return new Array<number>(count).fill(values[0]);
  const out = new Array<number>(count);
  for (let i = 0; i < count; i++) {
    const at = (i / (count - 1)) * (values.length - 1);
    const lo = Math.floor(at);
    const hi = Math.min(values.length - 1, lo + 1);
    out[i] = values[lo] + (values[hi] - values[lo]) * (at - lo);
  }
  return out;
}

const yOf = (height: number) => PAD_Y + (1 - height) * (H - PAD_Y * 2);

/** Heights 0..1 to an SVG path, smoothed with a Catmull-Rom spline. */
function toPath(heights: number[]) {
  if (heights.length === 0) return "";
  const pts = heights.map((h, i) => [(i / Math.max(1, heights.length - 1)) * W, yOf(h)]);
  let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return d;
}

const toArea = (line: string) => `${line}L${W} ${H}L0 ${H}Z`;

type Shape = { current: number[]; previous: number[] };
type Paths = { current: string; previous: string };

function buildPeriod(data: MetricPoint[], days: number, focus: number | null) {
  const current = data.slice(-days);
  const previous = data.slice(-days * 2, -days);
  const pick = (p: MetricPoint) => (focus === null ? sum(p.parts) : (p.parts[focus] ?? 0));
  const now = current.map(pick);
  const before = previous.map(pick);
  const all = [...now, ...before];
  const lo = all.length ? Math.min(0, Math.min(...all)) : 0;
  const hi = all.length ? Math.max(...all) * 1.08 : 1;
  const norm = (v: number) => (v - lo) / (hi - lo || 1);
  return {
    current,
    previous,
    now,
    before,
    shape: { current: resample(now.map(norm), SAMPLES), previous: resample(before.map(norm), SAMPLES) } as Shape,
    paths: { current: toPath(now.map(norm)), previous: toPath(before.map(norm)) } as Paths,
    norm,
  };
}

const total = (values: number[], span: Span | null) => sum(span ? values.slice(span.lo, span.hi + 1) : values);

function breakdown(points: MetricPoint[], span: Span | null, count: number) {
  const parts = new Array<number>(count).fill(0);
  for (const point of span ? points.slice(span.lo, span.hi + 1) : points) {
    for (let i = 0; i < count; i++) parts[i] += point.parts[i] ?? 0;
  }
  return parts;
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Each digit rolls on its own wheel; separators sit still. */
function RollingNumber({ value }: { value: string }) {
  const chars = value.split("");
  return (
    <span aria-hidden className="inline-flex tabular-nums">
      {chars.map((char, i) => {
        const key = chars.length - i;
        if (!DIGIT.test(char)) return <span key={`s${key}`}>{char}</span>;
        return (
          <span className="relative inline-block h-[1em] overflow-hidden leading-none" key={`d${key}`}>
            <span className="invisible">0</span>
            <span
              className="absolute inset-x-0 top-0 flex flex-col transition-transform duration-[380ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
              style={{ transform: `translateY(-${Number(char) * 10}%)` }}
            >
              {DIGITS.map((d) => (
                <span className="block h-[1em] leading-none" key={d}>
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

function spanOf(range: { a: number; b: number } | null, cursor: number | null, last: number) {
  if (range && range.a !== range.b) {
    return { span: { lo: Math.min(range.a, range.b), hi: Math.max(range.a, range.b) } as Span, ranged: true };
  }
  if (cursor !== null && cursor <= last) return { span: { lo: cursor, hi: cursor } as Span, ranged: false };
  return { span: null, ranged: false };
}

const KEYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

export function MetricCard({
  label,
  segments,
  data,
  periods = [7, 30, 90],
  defaultPeriod = 30,
  format = "number",
  currency = "USD",
  direction = "up",
  locale = "en-US",
  labels,
  className,
}: MetricCardProps) {
  const clipId = `${useId().replace(/:/g, "")}-lit`;
  const usable = periods.filter((days) => data.length >= days * 2);
  const options = usable.length ? usable : [Math.max(1, Math.floor(data.length / 2))];
  const [chosen, setChosen] = useState(defaultPeriod);
  const period = options.includes(chosen) ? chosen : options[options.length - 1];
  const [focus, setFocus] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [range, setRange] = useState<{ a: number; b: number } | null>(null);
  const drag = useRef<number | null>(null);
  const info = useMemo(() => buildPeriod(data, period, focus), [data, period, focus]);

  const currentRef = useRef<SVGPathElement>(null);
  const currentDimRef = useRef<SVGPathElement>(null);
  const areaRef = useRef<SVGPathElement>(null);
  const previousRef = useRef<SVGPathElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const shown = useRef<Shape>(info.shape);
  const morph = useRef({ raf: 0 });

  const money = useMemo(
    () =>
      new Intl.NumberFormat("en-US", {
        style: format === "currency" ? "currency" : "decimal",
        currency,
        maximumFractionDigits: 0,
      }),
    [format, currency],
  );
  const dayFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }),
    [locale],
  );
  const shortFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }),
    [locale],
  );
  const formatDay = (date: string) => dayFormat.format(new Date(`${date}T00:00:00Z`));
  const formatShort = (date: string) => shortFormat.format(new Date(`${date}T00:00:00Z`));

  // A new period or segment morphs the lines from where they are now.
  useEffect(() => {
    const from = shown.current;
    const to = info.shape;
    const m = morph.current;
    cancelAnimationFrame(m.raf);
    const paint = (paths: Paths) => {
      currentRef.current?.setAttribute("d", paths.current);
      currentDimRef.current?.setAttribute("d", paths.current);
      areaRef.current?.setAttribute("d", toArea(paths.current));
      previousRef.current?.setAttribute("d", paths.previous);
    };
    const land = () => {
      shown.current = to;
      paint(info.paths);
    };
    if (from === to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      land();
      return;
    }
    const start = performance.now();
    const frame = (now: number) => {
      const t = easeInOut(Math.min(1, (now - start) / MORPH_MS));
      const mix = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] - v) * t);
      shown.current = { current: mix(from.current, to.current), previous: mix(from.previous, to.previous) };
      if (t < 1) {
        paint({ current: toPath(shown.current.current), previous: toPath(shown.current.previous) });
        m.raf = requestAnimationFrame(frame);
      } else {
        land();
      }
    };
    m.raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(m.raf);
  }, [info.shape, info.paths]);

  const last = info.current.length - 1;

  const indexAt = useCallback(
    (clientX: number) => {
      const rect = chartRef.current?.getBoundingClientRect();
      if (!rect) return 0;
      return Math.round(clamp((clientX - rect.left) / rect.width, 0, 1) * last);
    },
    [last],
  );

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = indexAt(event.clientX);
    drag.current = at;
    setRange(null);
    setCursor(at);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const at = indexAt(event.clientX);
    if (drag.current !== null) {
      const anchor = drag.current;
      setRange((r) => (r || at !== anchor ? { a: anchor, b: at } : null));
      setCursor(at);
    } else if (event.pointerType === "mouse" && !range) {
      setCursor(at);
    }
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    if (event.pointerType !== "mouse") setCursor(null);
  };
  const clearRead = () => {
    setRange(null);
    setCursor(null);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") return clearRead();
    const move = event.key === "Home" ? -last : event.key === "End" ? last : KEYS[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const from = range ? range.b : (cursor ?? last);
    const to = clamp(from + move, 0, last);
    setRange(event.shiftKey ? { a: range ? range.a : from, b: to } : null);
    setCursor(to);
  };

  const { span, ranged } = spanOf(range, cursor, last);
  const day = span && !ranged ? info.current[span.lo] : undefined;
  const twin = span && !ranged ? info.previous[span.lo] : undefined;
  const value = total(info.now, span);
  const compare = total(info.before, span);
  const delta = compare ? (value - compare) / Math.abs(compare) : 0;
  let caption = labels.previousDays(period);
  if (ranged && span) {
    caption = labels.rangeVs(formatShort(info.current[span.lo].date), formatShort(info.current[span.hi].date), span.hi - span.lo + 1);
  } else if (day) {
    caption = labels.dayVs(formatDay(day.date), formatShort(twin?.date ?? day.date));
  }
  const fromZero = !compare && value !== 0;
  const better = fromZero ? (value > 0) === (direction === "up") : delta === 0 ? null : (delta > 0) === (direction === "up");
  const parts = breakdown(info.current, span, segments.length);
  const formatted = money.format(value);
  const valueText = ranged ? `${caption}: ${formatted}` : day ? `${formatDay(day.date)}: ${formatted}` : formatted;

  const xOf = (i: number) => (last ? (i / last) * W : W);
  const pct = (i: number) => (xOf(i) / W) * 100;
  const litFrom = ranged && span ? xOf(span.lo) : 0;
  const litTo = span ? xOf(span.hi) : W;
  const endY = info.now.length ? yOf(info.norm(info.now[last])) : 0;
  const firstDay = info.current[0];
  const lastDay = info.current.at(-1);
  const periodIndex = Math.max(0, options.indexOf(period));

  return (
    <div className={cn("w-full select-none rounded-[var(--radius-card)] border border-line bg-surface p-5 text-fg", className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 truncate text-[13px] text-fg-muted">
          {label}
          {focus !== null ? <span className="text-fg"> · {segments[focus]}</span> : null}
        </p>
        {options.length > 1 ? (
          <div dir="ltr" className="relative flex shrink-0 rounded-full bg-[var(--fill-soft)] p-0.5 text-[11.5px]">
            <span
              aria-hidden
              className="absolute top-0.5 bottom-0.5 left-0.5 w-11 rounded-full bg-surface ring-1 ring-line transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
              style={{ transform: `translateX(${periodIndex * 100}%)` }}
            />
            {options.map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={days === period}
                onClick={() => {
                  clearRead();
                  setChosen(days);
                }}
                className={cn(
                  "relative w-11 cursor-pointer rounded-full border-0 bg-transparent py-1 font-bold tabular-nums outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-[var(--focus)]",
                  days === period ? "text-fg" : "text-fg-muted hover:text-fg",
                )}
              >
                {labels.period(days)}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <p className="m-0 mt-3 text-[30px] font-bold leading-none tracking-tight">
        <span className="sr-only">{formatted}</span>
        <bdi dir="ltr">
          <RollingNumber value={formatted} />
        </bdi>
      </p>
      <div className="mt-1.5 flex min-h-5 items-center gap-2 text-[12.5px] tabular-nums">
        <span
          dir="ltr"
          className={cn(
            "shrink-0 font-bold",
            better === null ? "text-fg-muted" : better ? "text-[color-mix(in_oklab,var(--success)_70%,var(--ink))]" : "text-[var(--danger)]",
          )}
        >
          {fromZero
            ? `${value > 0 ? "▲" : "▼"} ${labels.fromZero ?? "new"}`
            : `${delta > 0 ? "▲" : delta < 0 ? "▼" : "•"} ${Math.abs(delta * 100).toFixed(1)}%`}
        </span>
        <span aria-live="polite" className="truncate text-fg-muted">
          {caption}
        </span>
        {ranged ? (
          <button
            type="button"
            onClick={clearRead}
            className="ms-auto shrink-0 cursor-pointer rounded-full border-0 bg-transparent px-2 py-0.5 text-[11.5px] text-fg-muted hover:bg-[var(--fill-soft)] hover:text-fg"
          >
            {labels.clear}
          </button>
        ) : null}
      </div>

      <div
        dir="ltr"
        ref={chartRef}
        role="slider"
        tabIndex={0}
        aria-label={labels.chart(label, period)}
        aria-valuemin={1}
        aria-valuemax={info.current.length}
        aria-valuenow={span ? span.hi + 1 : info.current.length}
        aria-valuetext={valueText}
        className="relative mt-5 h-28 cursor-crosshair touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] focus-visible:ring-offset-4"
        onBlur={() => setCursor(null)}
        onKeyDown={onKeyDown}
        onLostPointerCapture={release}
        onPointerCancel={release}
        onPointerDown={onPointerDown}
        onPointerLeave={() => {
          if (drag.current === null && !range) setCursor(null);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={release}
      >
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible" preserveAspectRatio="none" viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <clipPath id={clipId}>
              <rect height={H + 20} width={Math.max(0, litTo - litFrom)} x={litFrom} y={-10} />
            </clipPath>
          </defs>
          <line className="stroke-[var(--line)]" vectorEffect="non-scaling-stroke" x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} />
          <path
            ref={previousRef}
            className="fill-none stroke-[var(--text-muted)] opacity-50"
            d={info.paths.previous}
            strokeDasharray="3 4"
            strokeWidth={1.25}
            vectorEffect="non-scaling-stroke"
          />
          <path ref={areaRef} className="fill-[var(--metric,var(--text))] opacity-[0.08]" clipPath={`url(#${clipId})`} d={toArea(info.paths.current)} />
          <path
            ref={currentDimRef}
            className="fill-none stroke-[var(--metric,var(--text))] opacity-25"
            d={info.paths.current}
            strokeLinecap="round"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
          <path
            ref={currentRef}
            className="fill-none stroke-[var(--metric,var(--text))]"
            clipPath={`url(#${clipId})`}
            d={info.paths.current}
            strokeLinecap="round"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {ranged && span
          ? [span.lo, span.hi].map((i) => (
              <div key={i} aria-hidden className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--line)]" style={{ left: `${pct(i)}%` }} />
            ))
          : null}

        {day && span ? (
          <>
            <div aria-hidden className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--line)]" style={{ left: `${pct(span.lo)}%` }} />
            {twin ? (
              <div
                aria-hidden
                className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--text-muted)] bg-surface"
                style={{ left: `${pct(span.lo)}%`, top: `${(yOf(info.norm(info.before[span.lo])) / H) * 100}%` }}
              />
            ) : null}
            <div
              aria-hidden
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--metric,var(--text))] ring-4 ring-[var(--surface)]"
              style={{ left: `${pct(span.lo)}%`, top: `${(yOf(info.norm(info.now[span.lo])) / H) * 100}%` }}
            />
          </>
        ) : null}

        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute right-0 size-2 translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--metric,var(--text))] ring-4 ring-[var(--surface)] transition-[top,opacity] duration-[420ms] ease-[cubic-bezier(0.65,0,0.35,1)] motion-reduce:transition-none",
            span ? "opacity-0" : "opacity-100",
          )}
          style={{ top: `${(endY / H) * 100}%` }}
        />
      </div>

      <div dir="ltr" className="mt-2 flex justify-between text-[11px] tabular-nums text-fg-muted">
        <span>{firstDay ? formatShort(firstDay.date) : ""}</span>
        <span className="flex items-center gap-1.5">
          <span className="h-px w-3 border-t border-dashed border-[var(--text-muted)]" />
          {labels.previousPeriod}
        </span>
        <span>{lastDay ? formatShort(lastDay.date) : ""}</span>
      </div>

      {segments.length > 1 ? (
        <div className="mt-4 border-t border-line pt-4">
          <div aria-hidden className="flex h-1.5 gap-0.5">
            {segments.map((name, i) => (
              <span
                key={name}
                className={cn("min-w-0 rounded-full transition-[flex-grow,opacity] duration-300", SWATCHES[focus === i ? 0 : i % SWATCHES.length], focus !== null && focus !== i && "opacity-25")}
                style={{ flexGrow: Math.max(0, parts[i] ?? 0) }}
              />
            ))}
          </div>
          <ul className="m-0 -mx-2 mt-2.5 list-none p-0">
            {segments.map((name, i) => {
              const partsTotal = sum(parts);
              const share = partsTotal ? (parts[i] / partsTotal) * 100 : 0;
              return (
                <li key={name}>
                  <button
                    type="button"
                    aria-pressed={focus === i}
                    onClick={() => setFocus((f) => (f === i ? null : i))}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-2 py-1.5 text-start text-[13px] text-fg outline-none hover:bg-[var(--fill-soft)] focus-visible:ring-2 focus-visible:ring-[var(--focus)]",
                      focus === i && "bg-[var(--fill-soft)]",
                      focus !== null && focus !== i && "opacity-50",
                    )}
                  >
                    <span className={cn("size-2 shrink-0 rounded-full", SWATCHES[focus === i ? 0 : i % SWATCHES.length])} />
                    <span className="flex-1 truncate text-fg-muted">{name}</span>
                    <span dir="ltr" className="font-bold tabular-nums">{money.format(parts[i] ?? 0)}</span>
                    <span dir="ltr" className="w-10 text-end tabular-nums text-fg-muted">{share.toFixed(0)}%</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
