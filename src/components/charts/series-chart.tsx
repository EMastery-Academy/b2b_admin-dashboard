import { useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatDayMonth, formatNumber } from "@/lib/format";

export type SeriesInput = { key: string; total: number; points: number[] };

/** Fixed categorical order (validated, see b2b.css). "other" always takes the neutral slot. */
export function seriesColor(key: string, index: number): string {
  if (key === "other" || key === "(none)") return "var(--series-other)";
  return `var(--series-${(index % 6) + 1})`;
}

function safeKey(key: string, index: number): string {
  return `s${index}_${key.replace(/[^a-zA-Z0-9]/g, "")}`;
}

/**
 * Daily series as stacked areas (trend) or stacked bars (counts). Colour follows the series key's
 * slot in the API order (largest first, "other" last), so a range change never repaints survivors
 * mid-view. Legend lives beside the chart (`SeriesLegend`), labels via `labelOf`.
 */
export function SeriesChart({
  days,
  series,
  kind = "area",
  height = 260,
  stacked = true,
  labelOf = (key) => key,
}: {
  days: string[];
  series: SeriesInput[];
  kind?: "area" | "bar";
  height?: number;
  /** false = bars side by side, for series that overlap (finished is part of started). */
  stacked?: boolean;
  labelOf?: (key: string) => string;
}) {
  const { data, config, keys } = useMemo(() => {
    const keys = series.map((s, index) => ({ id: safeKey(s.key, index), key: s.key, color: seriesColor(s.key, index) }));
    const config: ChartConfig = {};
    keys.forEach((k) => (config[k.id] = { label: labelOf(k.key), color: k.color }));
    const data = days.map((day, i) => {
      const row: Record<string, string | number> = { day };
      series.forEach((s, index) => (row[keys[index].id] = s.points[i] ?? 0));
      return row;
    });
    return { data, config, keys };
  }, [days, series, labelOf]);

  const axis = {
    x: <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} tickFormatter={(v: string) => formatDayMonth(v)} />,
    y: <YAxis tickLine={false} axisLine={false} width={36} allowDecimals={false} />,
    grid: <CartesianGrid vertical={false} />,
    tip: (
      <ChartTooltip
        cursor={kind === "area" ? { stroke: "var(--line-strong, var(--line))" } : { fill: "var(--fill-soft)" }}
        content={<ChartTooltipContent indicator="dot" labelFormatter={(v) => formatDayMonth(String(v))} valueFormatter={(v) => formatNumber(Number(v))} />}
      />
    ),
  };

  return (
    <ChartContainer config={config} style={{ height, width: "100%" }} dir="ltr">
      {kind === "area" ? (
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          {axis.grid}
          {axis.x}
          {axis.y}
          {axis.tip}
          {keys.map((k) => (
            <Area key={k.id} dataKey={k.id} type="monotone" stackId="1" stroke={`var(--color-${k.id})`} strokeWidth={2} fill={`var(--color-${k.id})`} fillOpacity={0.18} />
          ))}
        </AreaChart>
      ) : (
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={stacked ? 2 : "20%"} barGap={2}>
          {axis.grid}
          {axis.x}
          {axis.y}
          {axis.tip}
          {keys.map((k, index) => (
            <Bar key={k.id} dataKey={k.id} stackId={stacked ? "1" : undefined} fill={`var(--color-${k.id})`} stroke="var(--surface)" strokeWidth={1}
              radius={!stacked || index === keys.length - 1 ? [4, 4, 0, 0] : 0} />
          ))}
        </BarChart>
      )}
    </ChartContainer>
  );
}

/** Legend with totals; identity is name + dot, never colour alone. */
export function SeriesLegend({ series, labelOf = (key) => key }: { series: SeriesInput[]; labelOf?: (key: string) => string }) {
  return (
    <ul className="b2b-legend">
      {series.map((s, index) => (
        <li key={s.key}>
          <span className="b2b-legend__dot" style={{ background: seriesColor(s.key, index) }} aria-hidden />
          {labelOf(s.key)}
          <span className="b2b-muted ma-num">{formatNumber(s.total)}</span>
        </li>
      ))}
    </ul>
  );
}
