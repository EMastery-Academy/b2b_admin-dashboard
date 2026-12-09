import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { PagedList } from "@/components/ui/paged-list";
import { Bars, Card, Empty, ErrorAlert, Kpi, Loading, PageHead } from "@/components/ui/kit";
import { Modal } from "@/components/ui/modal";
import { SeriesChart, SeriesLegend } from "@/components/charts/series-chart";
import { crm, crmKeys, type Contact } from "@/lib/api/crm";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { KeyValues, RangeBar, useRange } from "@/features/crm/ui";

const GROUP_LABELS: Record<string, [string, string]> = {
  seg: ["الشرائح", "Segments"],
  stage: ["مرحلة التسويق", "Marketing stage"],
  evt: ["أحداث", "Events"],
  src: ["المصدر", "Source"],
  form: ["النماذج", "Forms"],
  beh: ["السلوك", "Behaviour"],
  flag: ["علامات", "Flags"],
  other: ["أخرى", "Other"],
};

export default function ContactsPage() {
  const t = useT();
  const [range, setRange] = useRange();
  const [open, setOpen] = useState<string | null>(null);

  const stats = useQuery({ queryKey: crmKeys.marketingStats(range), queryFn: () => crm.marketingStats(range) });
  const tags = useQuery({ queryKey: crmKeys.tags, queryFn: crm.tags });
  const contact = useQuery({ queryKey: ["crm", "contact", open], queryFn: () => crm.contact(open!), enabled: Boolean(open) });

  const s = stats.data;
  const tagOptions = (tags.data?.groups ?? []).flatMap((g) => g.tags.map((x) => ({ value: x.tag, label: `${x.tag} (${x.count})` })));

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
              <SeriesChart days={s.days} series={s.signals} kind="bar" labelOf={(k) => (k === "other" ? t("أخرى", "Other") : k)} />
              <SeriesLegend series={s.signals} labelOf={(k) => (k === "other" ? t("أخرى", "Other") : k)} />
            </>
          ) : null}
        </Card>
        <Card title={t("توزيع الوسوم", "Tag distribution")}>
          {tags.isLoading ? <Loading /> : <ErrorAlert error={tags.error} />}
          {tags.data && !tags.data.groups.length ? <Empty icon="tag" text={t("لا توجد وسوم بعد.", "No tags yet.")} /> : null}
          <div style={{ display: "grid", gap: "var(--space-4)" }}>
            {(tags.data?.groups ?? []).map((g) => (
              <div key={g.group}>
                <p className="b2b-muted" style={{ margin: "0 0 4px" }}>{t(...(GROUP_LABELS[g.group] ?? [g.group, g.group]))}</p>
                <Bars rows={g.tags.slice(0, 8).map((x) => ({ label: x.tag, value: x.count, color: "var(--series-1)" }))} max={tags.data?.contacts || undefined} fmt={(v) => formatNumber(v)} />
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
            { key: "tags", header: t("الوسوم", "Tags"), cell: (c) => c.tags.slice(0, 4).map((x) => <span key={x} className="ma-tag ma-tag--soft" style={{ marginInlineEnd: 4 }}>{x}</span>), exportValue: (c) => c.tags.join(", ") },
            { key: "last_signal_at", header: t("آخر إشارة", "Last signal"), cell: (c) => (c.last_signal_at ? formatDate(c.last_signal_at) : "—") },
            { key: "last_marketing_email_at", header: t("آخر بريد تسويقي", "Last marketing email"), cell: (c) => (c.last_marketing_email_at ? formatDate(c.last_marketing_email_at) : "—") },
          ]}
          exportConfig={{ filename: "contacts", title: t("جهات الاتصال", "Contacts"), fetchSize: 200 }}
          empty={t("لا توجد جهات اتصال.", "No contacts.")}
        />
      </div>

      <Modal open={Boolean(open)} onOpenChange={(o) => !o && setOpen(null)} title={open ?? ""} size="lg">
        {contact.isLoading ? <Loading /> : <ErrorAlert error={contact.error} />}
        {contact.data ? (
          <KeyValues
            data={{
              ...contact.data,
              last_marketing_email_at: contact.data.last_marketing_email_at ? formatDateTime(String(contact.data.last_marketing_email_at)) : null,
            }}
          />
        ) : null}
      </Modal>
    </>
  );
}
