/* oxlint-disable react/only-export-components -- the filter hook lives with its bar */
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

import { Button } from "@/components/ui/kit";
import { SelectField } from "@/components/ui/select";
import { RangeBar, useRange } from "@/features/crm/ui";
import type { AssessmentAnalytics, AssessmentFilters } from "@/lib/api/assessments";
import { useT } from "@/lib/i18n";

const KEYS = ["version_id", "team_size", "level", "source", "question", "option"] as const;

/** One set of filters for both tabs, kept in the URL so a view can be shared. */
export function useAssessmentFilters() {
  const [params, setParams] = useSearchParams();
  const [range, setRange] = useRange();
  const { from, to } = range;
  const picked = KEYS.map((key) => params.get(key) ?? "").join("\n");

  const filters = useMemo<AssessmentFilters>(() => {
    const values = picked.split("\n");
    return { from, to, ...Object.fromEntries(KEYS.flatMap((key, i) => (values[i] ? [[key, values[i]]] : []))) };
  }, [from, to, picked]);

  const patch = useCallback(
    (next: Record<string, string | undefined>) =>
      setParams((prev) => {
        const out = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(next)) {
          if (value) out.set(key, value);
          else out.delete(key);
        }
        return out;
      }, { replace: true }),
    [setParams],
  );
  return { filters, range, setRange, patch, params };
}

const ALL = "all";
export const NO_SOURCE = "(none)";

export function sourceName(source: string | null, t: (ar: string, en?: string) => string): string {
  return !source || source === NO_SOURCE ? t("بدون مصدر", "No source") : source;
}

type FilterBarProps = ReturnType<typeof useAssessmentFilters> & {
  /** The same period without the other filters: what there is to choose from. */
  choices?: AssessmentAnalytics;
};

export function FilterBar({ filters, range, setRange, patch, choices }: FilterBarProps) {
  const t = useT();
  const select = (key: "version_id" | "team_size" | "level" | "source", label: string, options: { value: string; label: string }[]) =>
    options.length > 1 || filters[key] ? (
      <SelectField
        label={label}
        value={filters[key] ?? ALL}
        onChange={(value) => patch({ [key]: value === ALL ? undefined : value })}
        options={[
          { value: ALL, label },
          ...options,
          // Kept visible when the chosen value has nobody in this period.
          ...(filters[key] && !options.some((o) => o.value === filters[key]) ? [{ value: filters[key], label: filters[key] }] : []),
        ]}
      />
    ) : null;

  const question = choices?.questions.find((q) => q.id === filters.question);
  const option = question?.options.find((o) => o.id === filters.option);
  const active = KEYS.some((key) => filters[key]);

  return (
    <div className="as-filters">
      <RangeBar range={range} set={setRange} />
      <div className="as-filters__row">
        {select("team_size", t("كل أحجام الفرق", "All team sizes"), (choices?.team_sizes ?? []).map((o) => ({ value: o.id, label: o.label })))}
        {select("level", t("كل المستويات", "All levels"), (choices?.levels ?? []).map((o) => ({ value: o.id, label: o.name })))}
        {select("source", t("كل المصادر", "All sources"), (choices?.sources ?? []).map((o) => ({ value: o.source, label: sourceName(o.source, t) })))}
        {select("version_id", t("كل النسخ", "All versions"), (choices?.versions ?? []).map((v) => ({ value: v.version_id, label: t(`النسخة ${v.version}`, `Version ${v.version}`) })))}
        {active ? (
          <Button kind="ghost" sm icon="x" label={t("مسح الفلاتر", "Clear filters")} onClick={() => patch(Object.fromEntries(KEYS.map((key) => [key, undefined])))} />
        ) : null}
      </div>
      {filters.question ? (
        <p className="as-answer-filter">
          <span>
            {t("من أجابوا", "People who answered")} «<bdi>{option?.label ?? filters.option}</bdi>» {t("عن سؤال", "to")} «<bdi>{question?.label ?? filters.question}</bdi>»
          </span>
          <Button kind="ghost" sm icon="x" label={t("إلغاء", "Remove")} onClick={() => patch({ question: undefined, option: undefined })} />
        </p>
      ) : null}
    </div>
  );
}
