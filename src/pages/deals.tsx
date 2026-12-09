import { Link } from "react-router-dom";

import { PagedList } from "@/components/ui/paged-list";
import { PageHead } from "@/components/ui/kit";
import { crm, crmKeys, type Deal } from "@/lib/api/crm";
import { formatDate, formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { DEAL_STAGES, STATUS_FILTER, stageLabel } from "@/features/crm/labels";
import { StatusBadge } from "@/features/crm/ui";

export default function DealsPage() {
  const t = useT();
  const lang = useLang();
  const name = (d: Deal) => d.company || d.full_name || d.email || (d.bitrix_deal_id ? `#${d.bitrix_deal_id}` : "—");
  return (
    <>
      <PageHead title={t("الصفقات", "Deals")} sub={t("رحلات الصفقات من Bitrix مع العميل المرتبط", "Deal journeys from Bitrix with their lead")} />
      <PagedList<Deal>
        queryKeyBase={crmKeys.deals}
        fetchPage={(p) => crm.deals({ q: p.query, offset: p.offset, limit: p.limit, ...p.filters })}
        searchPlaceholder={t("شركة، اسم، بريد أو رقم الصفقة", "Company, name, email or deal id")}
        refreshOnFocus
        filters={[
          { key: "stage", label: t("المرحلة", "Stage"), options: DEAL_STAGES.map(([v, l]) => ({ value: v, label: l[lang] })) },
          { key: "status", label: t("حالة الرحلة", "Journey status"), options: STATUS_FILTER(t) },
        ]}
        columns={[
          { key: "company", header: t("الصفقة", "Deal"), cell: (d) => (d.lead_id ? <Link to={`/pipeline/${d.lead_id}`}>{name(d)}</Link> : name(d)), exportValue: name },
          { key: "bitrix_deal_id", header: "Bitrix", cell: (d) => <span className="b2b-mono">{d.bitrix_deal_id ?? "—"}</span>, exportValue: (d) => d.bitrix_deal_id },
          { key: "stage", header: t("المرحلة", "Stage"), cell: (d) => stageLabel(d.stage, lang), exportValue: (d) => stageLabel(d.stage, lang) },
          { key: "status", header: t("الرحلة", "Journey"), cell: (d) => <StatusBadge status={d.status} />, exportValue: (d) => d.status },
          { key: "current_step", header: t("الخطوة", "Step"), cell: (d) => <span className="b2b-mono">{d.current_step ?? "—"}</span> },
          { key: "next_run_at", header: t("التشغيل التالي", "Next run"), cell: (d) => (d.next_run_at ? formatDateTime(d.next_run_at) : "—") },
          { key: "sales_employees", header: t("فريق المبيعات", "Sales team"), align: "end", cell: (d) => d.sales_employees ?? "—" },
          { key: "started_at", header: t("بدأت", "Started"), cell: (d) => formatDate(d.started_at), exportValue: (d) => d.started_at, exportKind: "datetime" },
        ]}
        exportConfig={{ filename: "deals", title: t("الصفقات", "Deals"), fetchSize: 200 }}
        empty={t("لا توجد صفقات.", "No deals.")}
      />
    </>
  );
}
