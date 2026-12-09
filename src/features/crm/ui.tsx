/* oxlint-disable react/only-export-components -- small page helpers shared by the CRM pages */
import type * as React from "react";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

import { Badge, DateRange, Dl } from "@/components/ui/kit";
import { defaultRange } from "@/lib/dates";
import { useLang, useT } from "@/lib/i18n";
import { runStatusBadge } from "@/features/crm/labels";
import { describeTag, SEGMENTS } from "@/features/crm/tags";
import type { Range } from "@/lib/api/crm";

/** The page's KSA day range, kept in the URL (`?from=&to=`) so a view can be shared. */
export function useRange(days = 30): [Range & { from: string; to: string }, (next: Partial<Range>) => void, () => void] {
  const [params, setParams] = useSearchParams();
  const fallback = useMemo(() => defaultRange(days), [days]);
  const range = { from: params.get("from") || fallback.from, to: params.get("to") || fallback.to };
  const set = useCallback(
    (next: Partial<Range>) =>
      setParams((prev) => {
        const out = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(next)) {
          if (v) out.set(k, v);
          else out.delete(k);
        }
        return out;
      }, { replace: true }),
    [setParams],
  );
  const reset = useCallback(() => set({ from: undefined, to: undefined }), [set]);
  return [range, set, reset];
}

const PRESETS = [7, 30, 90] as const;

/** Preset chips + the kit date range, one row above the charts. */
export function RangeBar({ range, set }: { range: { from: string; to: string }; set: (next: Partial<Range>) => void }) {
  const t = useT();
  return (
    <div className="b2b-toolbar" style={{ marginBlockEnd: 0 }}>
      <Seg
        value={PRESETS.find((d) => { const r = defaultRange(d); return r.from === range.from && r.to === range.to; })?.toString() ?? ""}
        options={PRESETS.map((d) => ({ value: String(d), label: t(`${d} يومًا`, `${d} days`) }))}
        onChange={(v) => set(defaultRange(Number(v)))}
        label={t("الفترة", "Period")}
      />
      <DateRange from={range.from} to={range.to} onFrom={(from) => set({ from })} onTo={(to) => set({ to })} />
    </div>
  );
}

/** Segmented control (kit board-toggle styling). */
export function Seg<V extends string>({ value, options, onChange, label }: { value: V | ""; options: { value: V; label: string }[]; onChange: (v: V) => void; label: string }) {
  return (
    <div className="ma-board-toggle" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="ma-btn ma-btn--soft ma-btn--sm" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function StatusBadge({ status }: { status: string | null | undefined }) {
  return <Badge def={runStatusBadge(status)} />;
}

/** Long ids shown short, full value in the title. */
export function ShortId({ value }: { value: string | number | null | undefined }) {
  if (value == null || value === "") return <span className="b2b-muted">—</span>;
  const s = String(value);
  return <span className="b2b-mono" title={s}>{s.length > 14 ? `${s.slice(0, 8)}…${s.slice(-4)}` : s}</span>;
}

export function JsonView({ value }: { value: unknown }) {
  return (
    <pre className="b2b-mono" style={{ whiteSpace: "pre-wrap", margin: 0, maxHeight: 420, overflow: "auto" }}>
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function scalar(value: unknown): React.ReactNode {
  if (value === null || value === undefined || value === "") return <span className="b2b-muted">—</span>;
  if (typeof value === "boolean") return value ? "✓" : "✗";
  if (typeof value === "object") return <JsonView value={value} />;
  return <span className={typeof value === "number" ? "ma-num" : undefined}>{String(value)}</span>;
}

/** A status payload as a definition list: top-level keys as rows, nested values as JSON. */
export function KeyValues({ data }: { data: Record<string, unknown> | null | undefined }) {
  if (!data) return null;
  return <Dl rows={Object.entries(data).map(([k, v]) => [<span key={k} className="b2b-mono">{k}</span>, scalar(v)])} />;
}

/** Tags as readable chips ("يريد البدء خلال شهر (ساخن)"); the raw code shows on hover. */
export function TagChips({ tags, max, showGroup = true }: { tags: readonly string[] | null | undefined; max?: number; showGroup?: boolean }) {
  const lang = useLang();
  const list = (tags ?? []).filter(Boolean);
  if (!list.length) return <>—</>;
  const shown = max ? list.slice(0, max) : list;
  return (
    <span className="tg-list">
      {shown.map((tag) => {
        const d = describeTag(tag, lang);
        return (
          <span key={tag} className="tg" title={`${d.groupLabel} · ${tag}`}>
            {showGroup && d.group !== "other" ? <span className="tg__group">{d.groupLabel}:</span> : null}
            {d.label}
          </span>
        );
      })}
      {max && list.length > max ? <span className="tg" title={list.slice(max).map((t) => describeTag(t, lang).label).join("، ")}>+{list.length - max}</span> : null}
    </span>
  );
}

/** Segment codes (S01 ...) with their name; the team action shows on hover. */
export function SegmentChips({ codes }: { codes: readonly string[] | null | undefined }) {
  const lang = useLang();
  const list = (codes ?? []).filter(Boolean);
  if (!list.length) return <>—</>;
  return (
    <span className="tg-list">
      {list.map((code) => {
        const seg = SEGMENTS[code];
        return (
          <span key={code} className="tg" title={seg ? seg.action[lang] : code}>
            <span className="tg__group">{code}</span>
            {seg ? seg.name[lang] : null}
          </span>
        );
      })}
    </span>
  );
}
