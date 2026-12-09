import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { PagedList } from "@/components/ui/paged-list";
import { Bars, Card, Dl, Empty, ErrorAlert, Kpi, Loading, PageHead } from "@/components/ui/kit";
import { Modal } from "@/components/ui/modal";
import { SeriesChart, SeriesLegend } from "@/components/charts/series-chart";
import { crm, crmKeys, type Contact } from "@/lib/api/crm";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { RangeBar, StatusBadge, TagChips, useRange } from "@/features/crm/ui";
import { describeTag, signalLabel, TAG_GROUPS, tagText } from "@/features/crm/tags";

type ContactView = {
  email: string;
  lead_id: string | null;
  tags: string[];
  intent: number;
  last_marketing_email_at: string | null;
  runs: { workflow_id: string; automation: string; status: string; current_step: string | null; started_at: string }[];
};

export default function ContactsPage() {
  const t = useT();
  const lang = useLang();
  const [range, setRange] = useRange();
  const [open, setOpen] = useState<string | null>(null);

  const stats = useQuery({ queryKey: crmKeys.marketingStats(range), queryFn: () => crm.marketingStats(range) });
  const tags = useQuery({ queryKey: crmKeys.tags, queryFn: crm.tags });
  const contact = useQuery({ queryKey: ["crm", "contact", open], queryFn: () => crm.contact(open!), enabled: Boolean(open) });

  const s = stats.data;
  const tagOptions = (tags.data?.groups ?? []).flatMap((g) => g.tags.map((x) => ({ value: x.tag, label: `${tagText(x.tag, lang)} (${x.count})` })));
  const view = contact.data as ContactView | undefined;

  return (
    <>
      <PageHead title={t("جهات الاتصال والشرائح", "Contacts & segments")} sub={t("كما تراها الأتمتة التسويقية", "As the marketing automations see them")} actions={<RangeBar range={range} set={setRange} />} />
      <ErrorAlert error={stats.error} />
      <div className="b2b-grid b2b-grid--kpis">
        <Kpi label={t("جهات الاتصال", "Contacts")} icon="users" value={s ? formatNumber(s.contacts) : "…"} />
        <Kpi label={t("مهتمون بقوة", "Hot contacts")} icon="zap" value={s ? formatNumber(s.hot_contacts) : "…"} meta={s ? t(`نقاط ≥ ${s.hot_threshold}`, `score ≥ ${s.hot_threshold}`) : null} />
        <Kpi label={t("إشارات في الفترة", "Signals in range")} icon="chart" value={s ? formatNumber(s.signal_total) : "…"} />
        <Kpi label={t("تشغيلات أتمتة", "Automation runs")} icon="layers" value={s ? formatNumber(s.runs.reduce((n, r) => n + r.count, 0)) : "…"} />
      </div>

      <div className="b2b-grid b2b-grid--2 b2b-section">
        <Card title={t("الإشارات يوميًا", "Signals per day")}>
          {stats.isLoading ? <Loading /> : null}
          {s && !s.signal_total ? <Empty icon="chart" text={t("لا إشارات في هذه الفترة.", "No signals in this range.")} /> : null}
          {s && s.signal_total ? (
            <>
              <SeriesChart days={s.days} series={s.signals} kind="bar" labelOf={(k) => signalLabel(k, lang)} />
              <SeriesLegend series={s.signals} labelOf={(k) => signalLabel(k, lang)} />
            </>
          ) : null}
        </Card>
        <Card title={t("توزيع الوسوم", "Tag distribution")}>
          {tags.isLoading ? <Loading /> : <ErrorAlert error={tags.error} />}
          {tags.data && !tags.data.groups.length ? <Empty icon="tag" text={t("لا توجد وسوم بعد.", "No tags yet.")} /> : null}
          <div style={{ display: "grid", gap: "var(--space-4)" }}>
            {(tags.data?.groups ?? []).map((g) => (
              <div key={g.group}>
                <p className="b2b-muted" style={{ margin: "0 0 4px" }}>{TAG_GROUPS[g.group]?.[lang] ?? g.group}</p>
                <Bars rows={g.tags.slice(0, 8).map((x) => ({ label: describeTag(x.tag, lang).label, value: x.count, color: "var(--series-1)" }))} max={tags.data?.contacts || undefined} fmt={(v) => formatNumber(v)} />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="b2b-section">
        <PagedList<Contact>
          queryKeyBase={crmKeys.contacts}
          fetchPage={(p) => crm.contacts({ q: p.query, offset: p.offset, limit: p.limit, ...p.filters, sort: p.sort?.key })}
          searchPlaceholder={t("بريد، اسم أو شركة", "Email, name or company")}
          filters={[
            { key: "tag", label: t("الوسم", "Tag"), options: tagOptions },
            { key: "min_score", label: t("الاهتمام", "Intent"), options: [10, 25, 50, 100].map((n) => ({ value: String(n), label: `≥ ${n}` })) },
          ]}
          sort={{ options: [{ value: "updated", label: t("آخر تحديث", "Last updated") }, { value: "score", label: t("نقاط الاهتمام", "Intent score") }], initial: { key: "updated", dir: "desc" } }}
          columns={[
            { key: "email", header: t("البريد", "Email"), cell: (c) => <button type="button" className="ma-link" onClick={() => setOpen(c.email)}>{c.email}</button>, exportValue: (c) => c.email },
            { key: "full_name", header: t("الاسم", "Name"), cell: (c) => c.full_name ?? "—" },
            { key: "company", header: t("الشركة", "Company"), cell: (c) => c.company ?? "—" },
            { key: "intent_score", header: t("الاهتمام (30 يومًا)", "Intent (30d)"), align: "end", cell: (c) => <span className="ma-num">{c.intent_score}</span>, exportValue: (c) => c.intent_score, exportKind: "number" },
            { key: "tags", header: t("الوصف", "Profile"), cell: (c) => <TagChips tags={c.tags} max={4} showGroup={false} />, exportValue: (c) => c.tags.map((x) => tagText(x, lang)).join("، ") },
            { key: "last_signal_at", header: t("آخر إشارة", "Last signal"), cell: (c) => (c.last_signal_at ? formatDate(c.last_signal_at) : "—") },
            { key: "last_marketing_email_at", header: t("آخر بريد تسويقي", "Last marketing email"), cell: (c) => (c.last_marketing_email_at ? formatDate(c.last_marketing_email_at) : "—") },
          ]}
          exportConfig={{ filename: "contacts", title: t("جهات الاتصال", "Contacts"), fetchSize: 200 }}
          empty={t("لا توجد جهات اتصال.", "No contacts.")}
        />
      </div>

      <Modal open={Boolean(open)} onOpenChange={(o) => !o && setOpen(null)} title={open ?? ""} size="lg">
        {contact.isLoading ? <Loading /> : <ErrorAlert error={contact.error} />}
        {view ? (
          <div style={{ display: "grid", gap: "var(--space-4)" }}>
            <Dl
              rows={[
                [t("العميل", "Lead"), view.lead_id ? <Link key="lead" to={`/pipeline/${view.lead_id}`}>{t("فتح ملف العميل", "Open the lead")}</Link> : "—"],
                [t("نقاط الاهتمام (30 يومًا)", "Intent score (30 days)"), <span key="intent" className="ma-num">{formatNumber(view.intent ?? 0)}</span>],
                [t("آخر بريد تسويقي", "Last marketing email"), view.last_marketing_email_at ? formatDateTime(String(view.last_marketing_email_at)) : "—"],
                [t("الوصف", "Profile"), <TagChips key="tags" tags={view.tags} />],
              ]}
            />
            {view.runs?.length ? (
              <table className="ma-table">
                <thead><tr><th>{t("الأتمتة", "Automation")}</th><th>{t("الحالة", "Status")}</th><th>{t("الخطوة", "Step")}</th><th>{t("بدأت", "Started")}</th></tr></thead>
                <tbody>
                  {view.runs.map((r) => (
                    <tr key={r.workflow_id}><td>{r.automation}</td><td><StatusBadge status={r.status} /></td><td className="b2b-mono">{r.current_step ?? "—"}</td><td>{formatDateTime(r.started_at)}</td></tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
