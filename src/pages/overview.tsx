import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { Bars, Card, ErrorAlert, Kpi, Loading, PageHead } from "@/components/ui/kit";
import { SeriesChart, SeriesLegend, seriesColor } from "@/components/charts/series-chart";
import { crm, crmKeys, type LeadGroup } from "@/lib/api/crm";
import { formatNumber } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { CHANNEL_LABELS, FUNNEL_LABELS, messageSeriesLabel, sourceLabel, JOURNEY_LABELS, deltaPct, pct, stageLabel } from "@/features/crm/labels";
import { RangeBar, Seg, useRange } from "@/features/crm/ui";

export default function OverviewPage() {
  const t = useT();
  const lang = useLang();
  const [range, setRange] = useRange();
  const [group, setGroup] = useState<LeadGroup>("source");

  const overview = useQuery({ queryKey: crmKeys.overview(range), queryFn: () => crm.overview(range) });
  const funnel = useQuery({ queryKey: crmKeys.funnel(range), queryFn: () => crm.funnel(range) });
  const leads = useQuery({ queryKey: crmKeys.leadSeries(range, group), queryFn: () => crm.leadSeries(range, group) });
  const messages = useQuery({ queryKey: crmKeys.messages(range), queryFn: () => crm.messages(range) });

  const o = overview.data;
  const groupLabel = (key: string) =>
    group === "stage" ? stageLabel(key, lang) : group === "source" ? sourceLabel(key, lang) : key === "other" ? t("أخرى", "Other") : key === "(none)" ? t("غير محدد", "Not set") : key;
  const label = (map: Record<string, { ar: string; en: string }>, key: string) => map[key]?.[lang] ?? key;

  return (
    <>
      <PageHead title={t("نظرة عامة", "Overview")} sub={t("أداء أكاديمية المبيعات حسب يوم السعودية", "Sales Academy performance by KSA day")} actions={<RangeBar range={range} set={setRange} />} />

      <ErrorAlert error={overview.error} />
      <div className="b2b-grid b2b-grid--kpis">
        {(
          [
            ["leads", t("عملاء جدد", "New leads"), "users"],
            ["booked", t("حجزوا اجتماعًا", "Booked"), "calendar"],
            ["attended", t("حضروا", "Attended"), "check"],
            ["quotes", t("عروض أسعار", "Quotes"), "file"],
            ["won", t("صفقات رابحة", "Won"), "star"],
          ] as const
        ).map(([key, name, icon]) => (
          <Kpi key={key} label={name} icon={icon} value={o ? formatNumber(o[key].value) : "…"} delta={deltaPct(o?.[key].delta)}
            meta={o ? t(`السابق ${formatNumber(o[key].previous)}`, `prev ${formatNumber(o[key].previous)}`) : null} />
        ))}
        <Kpi label={t("من عميل إلى صفقة", "Lead → won")} icon="chart" value={o ? pct(o.lead_to_won) : "…"} />
      </div>

      <div className="b2b-grid b2b-grid--2" style={{ marginBlockStart: "var(--space-4)" }}>
        <Card
          title={t("العملاء يوميًا", "Leads per day")}
          actions={
            <Seg value={group} onChange={setGroup} label={t("التقسيم", "Group by")}
              options={[
                { value: "source", label: t("المصدر", "Source") },
                { value: "utm_source", label: "UTM" },
                { value: "country", label: t("الدولة", "Country") },
                { value: "stage", label: t("المرحلة", "Stage") },
              ]} />
          }
        >
          {leads.isLoading ? <Loading /> : <ErrorAlert error={leads.error} />}
          {leads.data ? (
            <>
              <SeriesChart days={leads.data.days} series={leads.data.series} kind="bar" labelOf={groupLabel} />
              <SeriesLegend series={leads.data.series} labelOf={groupLabel} />
            </>
          ) : null}
        </Card>

        <Card title={t("قمع الرحلة", "Journey funnel")}>
          {funnel.isLoading ? <Loading /> : <ErrorAlert error={funnel.error} />}
          {funnel.data ? (
            <>
              <Bars
                rows={funnel.data.steps.map((s) => ({ label: label(FUNNEL_LABELS, s.tag), value: s.count, color: "var(--series-1)" }))}
                fmt={(v) => formatNumber(v)}
              />
              <table className="ma-table" style={{ marginBlockStart: "var(--space-3)" }}>
                <thead>
                  <tr><th>{t("المرحلة", "Step")}</th><th>{t("من السابقة", "From previous")}</th><th>{t("من البداية", "From top")}</th></tr>
                </thead>
                <tbody>
                  {funnel.data.steps.map((s) => (
                    <tr key={s.tag}><td>{label(FUNNEL_LABELS, s.tag)}</td><td className="ma-num">{pct(s.from_previous)}</td><td className="ma-num">{pct(s.from_top)}</td></tr>
                  ))}
                </tbody>
              </table>
              <p className="b2b-muted" style={{ marginBlockStart: "var(--space-3)" }}>
                {t("خروج: ", "Exits: ")}
                {funnel.data.exits.map((e) => `${label(FUNNEL_LABELS, e.tag)} ${formatNumber(e.count)}`).join(" · ")}
              </p>
            </>
          ) : null}
        </Card>

        <Card title={t("الرسائل يوميًا", "Messages per day")}>
          {messages.isLoading ? <Loading /> : <ErrorAlert error={messages.error} />}
          {messages.data ? (
            <>
              <SeriesChart days={messages.data.days} series={messages.data.series} kind="bar" labelOf={(k) => messageSeriesLabel(k, lang)} />
              <SeriesLegend series={messages.data.series} labelOf={(k) => messageSeriesLabel(k, lang)} />
              <table className="ma-table" style={{ marginBlockStart: "var(--space-3)" }}>
                <thead>
                  <tr>
                    <th>{t("القناة", "Channel")}</th><th>{t("نجحت", "Succeeded")}</th><th>{t("فشلت", "Failed")}</th><th>{t("تخطي", "Skipped")}</th><th>{t("بانتظار", "Pending")}</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(messages.data.totals).map(([channel, s]) => (
                    <tr key={channel}>
                      <td>{label(CHANNEL_LABELS, channel)}</td>
                      <td className="ma-num">{formatNumber(s.succeeded)}</td>
                      <td className="ma-num" style={s.failed ? { color: "var(--danger)", fontWeight: 600 } : undefined}>{formatNumber(s.failed)}</td>
                      <td className="ma-num">{formatNumber(s.skipped)}</td>
                      <td className="ma-num">{formatNumber(s.pending)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}
        </Card>

        <Card title={t("الرحلات النشطة", "Active journeys")}>
          {o ? (
            <dl className="ma-dl">
              {Object.entries(o.journeys).map(([k, v]) => (
                <div key={k} style={{ display: "contents" }}>
                  <dt>{label(JOURNEY_LABELS, k)}</dt>
                  <dd className="ma-num" style={k.startsWith("failed") && v ? { color: "var(--danger)", fontWeight: 600 } : undefined}>
                    {formatNumber(v)}
                    {k.startsWith("failed") && v ? <> · <Link to="/runs?view=steps">{t("عرض", "view")}</Link></> : null}
                  </dd>
                </div>
              ))}
            </dl>
          ) : <Loading />}
        </Card>

        <Card title={t("حسب المصدر", "By source")}>
          {o ? <Bars rows={o.by_source.map((r, i) => ({ label: sourceLabel(r.key, lang), value: r.count, color: seriesColor(r.key, i) }))} fmt={(v) => formatNumber(v)} /> : <Loading />}
        </Card>

        <Card title={t("حسب الدولة", "By country")}>
          {o ? <Bars rows={o.by_country.map((r) => ({ label: r.key === "(none)" ? t("غير محدد", "Not set") : r.key, value: r.count, color: "var(--series-5)" }))} fmt={(v) => formatNumber(v)} /> : <Loading />}
        </Card>
      </div>
    </>
  );
}
