import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { SeriesChart, SeriesLegend } from "@/components/charts/series-chart";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Card, Empty, Kpi } from "@/components/ui/kit";
import type { AssessmentAnalytics, Band } from "@/lib/api/assessments";
import { formatNumber, formatPercent } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { sourceName } from "./filters";

type T = (ar: string, en?: string) => string;
const num = (value: number | null) => (value === null ? "—" : formatNumber(value));
const pct = (value: number | null) => (value === null ? "—" : formatPercent(value));

const BANDS: { id: Band; label: { ar: string; en: string } }[] = [
  { id: "weak", label: { ar: "يحتاج تدخل", en: "Needs work" } },
  { id: "medium", label: { ar: "متوسط", en: "Medium" } },
  { id: "strong", label: { ar: "قوي", en: "Strong" } },
];

/** A bar with its name, count and share. A button when it leads to the people behind it. */
function ShareRow({ label, count, share, note, onClick, hint }: { label: ReactNode; count: number; share: number | null; note?: ReactNode; onClick?: () => void; hint?: string }) {
  const inner = (
    <>
      <span className="as-share__label"><bdi>{label}</bdi></span>
      <span className="as-share__value ma-num">
        {formatNumber(count)} <span className="b2b-muted">{pct(share)}</span>
      </span>
      <span className="as-share__track" aria-hidden>
        <span style={{ width: `${share ?? 0}%` }} />
      </span>
      {note ? <span className="as-share__note">{note}</span> : null}
    </>
  );
  return (
    <li>
      {onClick && count ? (
        <button type="button" className="as-share" onClick={onClick} title={hint}>
          {inner}
        </button>
      ) : (
        <div className="as-share">{inner}</div>
      )}
    </li>
  );
}

type Props = {
  data: AssessmentAnalytics;
  /** Opens the people who gave an answer. */
  onAnswer: (question: string, option: string) => void;
  onLevel: (level: string) => void;
};

export function AssessmentAnalyticsView({ data, onAnswer, onLevel }: Props) {
  const t = useT();
  const { totals } = data;
  if (!totals.completed && !totals.started)
    return (
      <Card>
        <Empty text={t("لا توجد إجابات في هذه المدة أو بهذه الفلاتر.", "No answers in this period or with these filters.")} />
      </Card>
    );

  // Finished first, so it keeps its colour when a filter hides the starts.
  const series = [...data.series].sort((a, b) => (a.key === "completed" ? -1 : b.key === "completed" ? 1 : 0));
  const seriesName = (key: string) => (key === "completed" ? t("أنهوا التقييم", "Finished") : t("بدأوا", "Started"));
  const people = t("اعرض الأشخاص", "Show the people");

  return (
    <div className="as-stack">
      <div className="b2b-grid b2b-grid--kpis">
        <Kpi label={t("بدأوا التقييم", "Started")} icon="users" value={num(totals.started)} meta={totals.started === null ? t("لا يُحسب مع هذا الفلتر", "Not counted with this filter") : null} />
        <Kpi label={t("أنهوا التقييم", "Finished")} icon="check" value={num(totals.completed)} />
        <Kpi label={t("نسبة الإكمال", "Completion rate")} icon="chart" value={pct(totals.completion_rate)} />
        <Kpi label={t("متوسط الدرجة", "Average score")} icon="star" value={num(totals.avg_score)} meta={t("من 100", "out of 100")} />
      </div>

      <Card title={t("المشاركات يوميًا", "Attempts per day")}>
        <SeriesChart days={data.days} series={series} kind="bar" stacked={false} height={240} labelOf={seriesName} />
        <SeriesLegend series={series} labelOf={seriesName} />
      </Card>

      {totals.completed ? (
        <>
          <div className="b2b-grid b2b-grid--2">
            <Card title={t("توزيع الدرجات", "Score distribution")}>
              <Histogram data={data} t={t} />
            </Card>
            <Card title={t("المستويات", "Levels")}>
              <ul className="as-shares">
                {data.levels.map((level) => (
                  <ShareRow key={level.id} label={level.name} count={level.count} share={level.percent} note={t(`${level.min}–${level.max} من 100`, `${level.min}–${level.max} out of 100`)} onClick={() => onLevel(level.id)} hint={people} />
                ))}
              </ul>
            </Card>
          </div>
          <Axes data={data} t={t} />
        </>
      ) : null}

      {data.funnel ? <Funnel steps={data.funnel} t={t} /> : null}

      {totals.completed ? (
        <section aria-labelledby="as-questions">
          <h2 id="as-questions" className="as-h">{t("إجابات كل سؤال", "Answers to each question")}</h2>
          <p className="b2b-muted as-sub">{t("إجابات من أنهوا التقييم فقط. اضغط على أي إجابة لترى أصحابها.", "People who finished only. Select an answer to see who gave it.")}</p>
          <div className="b2b-grid b2b-grid--2">
            {data.questions.map((q, index) => (
              <Card key={q.id} title={<bdi>{`${index + 1}. ${q.label}`}</bdi>}>
                <p className="b2b-muted as-sub">
                  {q.axis ? <><bdi>{q.axis}</bdi> · </> : null}
                  {t(`أجاب عنه ${formatNumber(q.answered)}`, `${formatNumber(q.answered)} answered`)}
                  {q.retired ? ` · ${t("سؤال من نسخة سابقة", "From an earlier version")}` : null}
                </p>
                <ul className="as-shares">
                  {q.options.map((o) => (
                    <ShareRow key={o.id} label={o.label} count={o.count} share={o.percent} note={o.retired && !q.retired ? t("إجابة من نسخة سابقة", "From an earlier version") : null} onClick={() => onAnswer(q.id, o.id)} hint={people} />
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {totals.completed ? data.by_team_size.map((table) => <TeamSizeTable key={table.question_id} table={table} t={t} />) : null}

      <Card flush title={t("المصادر", "Sources")}>
        <div className="ma-table-wrap">
          <table className="ma-table">
            <thead>
              <tr>
                <th>{t("المصدر", "Source")}</th>
                <th>{t("بدأوا", "Started")}</th>
                <th>{t("أنهوا", "Finished")}</th>
                <th>{t("متوسط الدرجة", "Average score")}</th>
              </tr>
            </thead>
            <tbody>
              {data.sources.map((s) => (
                <tr key={s.source}>
                  <td>{sourceName(s.source, t)}</td>
                  <td className="ma-num">{num(s.started)}</td>
                  <td className="ma-num">{num(s.completed)}</td>
                  <td className="ma-num">{num(s.avg_score)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Histogram({ data, t }: { data: AssessmentAnalytics; t: T }) {
  const rows = data.scores.map((s) => ({ range: `${s.from}–${s.to}`, count: s.count }));
  return (
    <ChartContainer config={{ count: { label: t("أشخاص", "People"), color: "var(--series-1)" } }} style={{ height: 240, width: "100%" }} dir="ltr">
      <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="range" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={2} />
        <YAxis tickLine={false} axisLine={false} width={36} allowDecimals={false} />
        <ChartTooltip cursor={{ fill: "var(--fill-soft)" }} content={<ChartTooltipContent indicator="dot" valueFormatter={(v) => formatNumber(Number(v))} />} />
        <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

/** Averages, and how many people are weak, medium or strong on each axis. */
function Axes({ data, t }: { data: AssessmentAnalytics; t: T }) {
  const scored = data.axes.filter((a) => a.average !== null);
  if (!scored.length) return null;
  const weakest = Math.min(...scored.map((a) => a.average ?? 0));
  return (
    <Card title={t("المحاور: أين يحتاج العملاء إلى المساعدة", "Axes: where customers need help")}>
      <ul className="b2b-legend as-bands">
        {BANDS.map((band) => (
          <li key={band.id}>
            <span className="b2b-legend__dot" data-band={band.id} aria-hidden />
            {t(band.label.ar, band.label.en)}
          </li>
        ))}
      </ul>
      <div className="ma-table-wrap">
        <table className="ma-table as-axes">
          <thead>
            <tr>
              <th>{t("المحور", "Axis")}</th>
              <th>{t("المتوسط", "Average")}</th>
              <th className="as-axes__chart">{t("توزيع الأشخاص", "People")}</th>
              {BANDS.map((band) => <th key={band.id}>{t(band.label.ar, band.label.en)}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.axes.map((axis) => (
              <tr key={axis.id}>
                <td>
                  <bdi>{axis.label}</bdi>
                  {axis.average === weakest ? <span className="b2b-muted"> · {t("الأضعف", "weakest")}</span> : null}
                </td>
                <td className="ma-num"><strong>{pct(axis.average)}</strong></td>
                <td className="as-axes__chart">
                  <span className="as-segments" aria-hidden>
                    {BANDS.map((band) => (axis[band.id] ? <span key={band.id} data-band={band.id} style={{ flexGrow: axis[band.id] }} title={`${t(band.label.ar, band.label.en)}: ${axis[band.id]}`} /> : null))}
                  </span>
                </td>
                {BANDS.map((band) => <td key={band.id} className="ma-num">{num(axis[band.id])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Funnel({ steps, t }: { steps: NonNullable<AssessmentAnalytics["funnel"]>; t: T }) {
  const worst = Math.max(...steps.map((s) => s.lost));
  const name = (step: (typeof steps)[number], index: number) =>
    step.key === "started" ? t("بدأوا التقييم", "Started") : step.key === "completed" ? t("أرسلوا بياناتهم ورأوا النتيجة", "Sent their details and saw the result") : `${index}. ${step.label}`;
  return (
    <Card title={t("أين يتوقف الناس", "Where people stop")}>
      <ul className="as-shares as-shares--funnel">
        {steps.map((step, index) => (
          <ShareRow
            key={step.key}
            label={name(step, index)}
            count={step.count}
            share={step.percent}
            note={step.lost ? (
              <span className={step.lost === worst ? "as-worst" : undefined}>
                {t(`توقف قبلها ${formatNumber(step.lost)}`, `${formatNumber(step.lost)} stopped before this`)}
                {step.lost === worst ? ` · ${t("أكبر توقف", "biggest drop")}` : ""}
              </span>
            ) : null}
          />
        ))}
      </ul>
    </Card>
  );
}

/** Counts, tinted by size: which team size reports which challenge. */
function TeamSizeTable({ table, t }: { table: AssessmentAnalytics["by_team_size"][number]; t: T }) {
  const max = Math.max(1, ...table.rows.flatMap((row) => row.counts));
  return (
    <Card flush title={<><bdi>{table.label}</bdi> {t("(حسب حجم الفريق)", "(by team size)")}</>}>
      <div className="ma-table-wrap">
        <table className="ma-table">
          <thead>
            <tr>
              <th>{t("الإجابة", "Answer")}</th>
              {table.team_sizes.map((size) => <th key={size.id}><bdi>{size.label}</bdi></th>)}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.id}>
                <td><bdi>{row.label}</bdi></td>
                {row.counts.map((count, i) => (
                  <td key={table.team_sizes[i].id} className="ma-num" style={count ? { background: `color-mix(in srgb, var(--series-1) ${Math.round((count / max) * 36)}%, transparent)` } : undefined}>
                    {formatNumber(count)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
