import { Link } from "react-router-dom";

import { PagedList } from "@/components/ui/paged-list";
import { PageHead } from "@/components/ui/kit";
import { crm, crmKeys, type Lead } from "@/lib/api/crm";
import { formatDate } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { FUNNEL_LABELS, LEAD_SOURCES, LEAD_STAGES, STATUS_FILTER, sourceLabel, stageLabel } from "@/features/crm/labels";
import { StatusBadge } from "@/features/crm/ui";

function leadQuery(params: { query?: string; offset: number; limit: number; filters: Record<string, string> }) {
  return { q: params.query, offset: params.offset, limit: params.limit, ...params.filters };
}

export default function PipelinePage() {
  const t = useT();
  const lang = useLang();
  const name = (l: Lead) => l.company || l.full_name || l.email || "—";

  return (
    <>
      <PageHead title={t("مسار العملاء", "Pipeline")} sub={t("المرحلة من Bitrix؛ الرحلة تتبعها تلقائيًا", "Stages come from Bitrix; the journey follows them")} />
      <PagedList<Lead>
        queryKeyBase={crmKeys.leads}
        fetchPage={(p) => crm.leads(leadQuery(p))}
        searchPlaceholder={t("شركة، اسم، بريد، هاتف أو رقم Bitrix", "Company, name, email, phone or Bitrix id")}
        refreshOnFocus
        filters={[
          { key: "stage", label: t("المرحلة", "Stage"), options: LEAD_STAGES.map(([v, l]) => ({ value: v, label: l[lang] })) },
          { key: "source", label: t("المصدر", "Source"), options: LEAD_SOURCES.map(([v, l]) => ({ value: v, label: l[lang] })) },
          { key: "status", label: t("حالة الرحلة", "Journey status"), options: STATUS_FILTER(t) },
          { key: "tag", label: t("وسم الرحلة", "Journey tag"), options: Object.entries(FUNNEL_LABELS).map(([v, l]) => ({ value: v, label: l[lang] })) },
        ]}
        board={{
          stageFilterKey: "stage",
          columns: LEAD_STAGES.filter(([v]) => v !== "junk").map(([v, l]) => ({ value: v, label: l[lang] })),
          getId: (l) => l.lead_id,
          getStage: (l) => l.stage ?? "new",
          canMove: false,
          move: () => Promise.reject(new Error(t("غيّر المرحلة من Bitrix", "Change the stage in Bitrix"))),
          invalidateKeys: [crmKeys.leads],
          renderCard: (l) => (
            <Link to={`/pipeline/${l.lead_id}`} className="ma-board-card__link" style={{ display: "grid", gap: 4, color: "inherit", textDecoration: "none" }}>
              <strong>{name(l)}</strong>
              {l.company && l.full_name ? <span className="b2b-muted">{l.full_name}</span> : null}
              <span className="b2b-muted">{[sourceLabel(l.source, lang), l.country_code, formatDate(l.created_at)].filter(Boolean).join(" · ")}</span>
              <StatusBadge status={l.status} />
            </Link>
          ),
        }}
        columns={[
          { key: "company", header: t("العميل", "Lead"), cell: (l) => <Link to={`/pipeline/${l.lead_id}`}>{name(l)}</Link>, exportValue: name },
          { key: "full_name", header: t("الاسم", "Name"), cell: (l) => l.full_name ?? "—" },
          { key: "email", header: t("البريد", "Email"), cell: (l) => <span className="b2b-mono">{l.email ?? "—"}</span>, exportValue: (l) => l.email },
          { key: "stage", header: t("المرحلة", "Stage"), cell: (l) => stageLabel(l.stage, lang), exportValue: (l) => stageLabel(l.stage, lang) },
          { key: "status", header: t("الرحلة", "Journey"), cell: (l) => <StatusBadge status={l.status} />, exportValue: (l) => l.status },
          { key: "source", header: t("المصدر", "Source"), cell: (l) => sourceLabel(l.source, lang), exportValue: (l) => l.source },
          { key: "utm_source", header: "UTM", cell: (l) => l.utm_source ?? "—" },
          { key: "country_code", header: t("الدولة", "Country"), cell: (l) => l.country_code ?? "—" },
          { key: "sales_employees", header: t("فريق المبيعات", "Sales team"), align: "end", cell: (l) => l.sales_employees ?? l.employees_band ?? "—" },
          { key: "created_at", header: t("أُنشئ", "Created"), cell: (l) => formatDate(l.created_at), exportValue: (l) => l.created_at, exportKind: "datetime" },
        ]}
        exportConfig={{ filename: "leads", title: t("العملاء", "Leads"), fetchSize: 200 }}
        empty={t("لا يوجد عملاء بهذه المعايير.", "No leads match.")}
      />
    </>
  );
}
