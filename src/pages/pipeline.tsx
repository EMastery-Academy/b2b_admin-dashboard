import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PagedList, type QuickQueryGroup } from "@/components/ui/paged-list";
import { Button, ErrorAlert, PageHead } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { useCan } from "@/lib/auth/store";
import { crm, crmKeys, type Lead } from "@/lib/api/crm";
import { formatDate } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { FUNNEL_LABELS, LEAD_SOURCES, LEAD_STAGES, STATUS_FILTER, runStatusBadge, sourceLabel, stageLabel } from "@/features/crm/labels";
import { SegmentChips, StatusBadge, TagChips } from "@/features/crm/ui";
import { describeTag, groupOptions, SEGMENTS, segmentText, tagText } from "@/features/crm/tags";

type L = { ar: string; en: string };

/** Where a lead stands now (backend FUNNEL_POSITIONS / FUNNEL_FLAGS). */
const FUNNEL_QUERIES: [string, L, L][] = [
  ["registered", { ar: "سجّل ولم يحجز", en: "Registered, not booked" }, { ar: "ترك بياناته ولم يحجز جلسة بعد", en: "Left details, no session booked yet" }],
  ["booked", { ar: "حجز وينتظر الجلسة", en: "Booked, session ahead" }, { ar: "حجز جلسة ولم تُعقد بعد", en: "Session booked, not held yet" }],
  ["no_show", { ar: "لم يحضر", en: "Missed the session" }, { ar: "غاب عن الجلسة ولم يحضر بعدها", en: "Missed the session and has not attended since" }],
  ["attended", { ar: "حضر ولم يستلم عرضًا", en: "Attended, no quote yet" }, { ar: "حضر الجلسة وينتظر عرض السعر", en: "Attended, waiting for a quote" }],
  ["quoted", { ar: "استلم عرضًا ولم يُغلق", en: "Quoted, not closed" }, { ar: "أُرسل له عرض السعر والصفقة مفتوحة", en: "Quote sent, deal still open" }],
  ["won", { ar: "أصبح عميلًا", en: "Customer" }, { ar: "الصفقة رابحة", en: "Deal won" }],
  ["nurture", { ar: "في الرعاية", en: "In nurture" }, { ar: "في برنامج رسائل الرعاية", en: "In the nurture message track" }],
];
const HEAT_TAGS = ["time:month", "time:3months", "time:exploring"];
const SEGMENT_TAG_GROUPS = ["time", "plan", "role", "sector", "pain", "src", "geo"];

function leadQuery(params: { query?: string; offset: number; limit: number; filters: Record<string, string> }) {
  return { q: params.query, offset: params.offset, limit: params.limit, ...params.filters };
}

export default function PipelinePage() {
  const t = useT();
  const lang = useLang();
  const name = (l: Lead) => l.company || l.full_name || l.email || "—";
  const client = useQueryClient();
  const canAct = useCan("pipeline.act");
  const facets = useQuery({ queryKey: crmKeys.leadFacets, queryFn: crm.leadFacets, staleTime: 30_000 });
  const sync = useMutation({
    mutationFn: crm.syncLeads,
    onSuccess: (r) => {
      toast.success(
        t(
          `تمت المزامنة مع Bitrix: ${r.checked} عميل، ${r.deleted} محذوف، ${r.updated} محدّث`,
          `Synced with Bitrix: ${r.checked} checked, ${r.deleted} deleted, ${r.updated} updated`,
        ),
      );
      void client.invalidateQueries({ queryKey: crmKeys.leads });
      void client.invalidateQueries({ queryKey: crmKeys.leadFacets });
    },
  });
  const f = facets.data;
  const count = (rec: Record<string, number> | undefined, key: string) => (f ? rec?.[key] ?? 0 : undefined);

  const quickQueries: QuickQueryGroup[] = [
    {
      label: t("مرحلة الرحلة", "Journey step"),
      queries: FUNNEL_QUERIES.map(([key, label, hint]) => ({
        key, label: label[lang], hint: hint[lang], filters: { funnel: key },
        count: key === "nurture" ? count(f?.flags, key) : count(f?.funnel, key),
      })),
    },
    {
      label: t("الحرارة", "Heat"),
      queries: HEAT_TAGS.map((tag) => ({ key: tag, label: describeTag(tag, lang).label, filters: { segment_tag: tag }, count: count(f?.tags, tag) })),
    },
    {
      label: t("الشريحة", "Segment"),
      queries: Object.entries(f?.segments ?? {}).map(([code, n]) => ({
        key: code, label: segmentText(code, lang), hint: SEGMENTS[code]?.action[lang], filters: { segment: code }, count: n,
      })),
    },
    {
      label: t("حالة الرحلة", "Journey status"),
      queries: Object.entries(f?.statuses ?? {}).filter(([k]) => k !== "(none)").map(([status, n]) => ({
        key: status, label: runStatusBadge(status)?.label[lang] ?? status, filters: { status }, count: n,
      })),
    },
  ].filter((g) => g.queries.length > 0);

  return (
    <>
      <PageHead
        title={t("مسار العملاء", "Pipeline")}
        sub={t("المرحلة من Bitrix؛ الرحلة تتبعها تلقائيًا. العملاء المحذوفون من Bitrix لا يظهرون هنا", "Stages come from Bitrix; the journey follows them. Leads deleted in Bitrix are left out")}
        actions={
          canAct ? (
            <Button
              icon="refresh"
              label={sync.isPending ? t("جارٍ المزامنة…", "Syncing…") : t("مزامنة مع Bitrix", "Sync with Bitrix")}
              disabled={sync.isPending}
              onClick={() => sync.mutate()}
            />
          ) : null
        }
      />
      <ErrorAlert error={sync.error} />
      <PagedList<Lead>
        queryKeyBase={crmKeys.leads}
        fetchPage={(p) => crm.leads(leadQuery(p))}
        searchPlaceholder={t("شركة، اسم، بريد، هاتف أو رقم Bitrix", "Company, name, email, phone or Bitrix id")}
        refreshOnFocus
        filters={[
          { key: "stage", label: t("المرحلة", "Stage"), options: LEAD_STAGES.map(([v, l]) => ({ value: v, label: l[lang] })) },
          { key: "source", label: t("المصدر", "Source"), options: LEAD_SOURCES.map(([v, l]) => ({ value: v, label: l[lang] })) },
          { key: "status", label: t("حالة الرحلة", "Journey status"), options: [...STATUS_FILTER(t), { value: "deleted", label: t("محذوف من Bitrix", "Deleted in Bitrix") }] },
          { key: "funnel", label: t("أين وصل", "Where they are"), options: FUNNEL_QUERIES.map(([v, l]) => ({ value: v, label: l[lang] })) },
          { key: "tag", label: t("مرّ بخطوة", "Reached step"), options: Object.entries(FUNNEL_LABELS).map(([v]) => ({ value: v, label: describeTag(v, lang).label })) },
          { key: "segment", label: t("الشريحة", "Segment"), options: Object.keys(SEGMENTS).map((code) => ({ value: code, label: segmentText(code, lang) })) },
          { key: "segment_tag", label: t("إجابة الحجز", "Booking answer"), options: SEGMENT_TAG_GROUPS.flatMap((g) => groupOptions(g, lang).map((o) => ({ value: o.value, label: tagText(o.value, lang) }))) },
        ]}
        quickQueries={quickQueries}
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
              {l.segment_tags?.length ? <TagChips tags={l.segment_tags.filter((x) => x.startsWith("time:") || x.startsWith("plan:"))} showGroup={false} /> : null}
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
          { key: "segments", header: t("الشريحة", "Segment"), cell: (l) => <SegmentChips codes={l.segments} />, exportValue: (l) => (l.segments ?? []).map((c) => segmentText(c, lang)).join("، ") },
          { key: "answers", header: t("إجابات الحجز", "Booking answers"), cell: (l) => <TagChips tags={(l.segment_tags ?? []).filter((x) => ["time", "plan", "role", "sector"].includes(x.split(":")[0]))} showGroup={false} max={3} />, exportValue: (l) => (l.segment_tags ?? []).map((x) => tagText(x, lang)).join("، ") },
          { key: "source", header: t("المصدر", "Source"), cell: (l) => sourceLabel(l.source, lang), exportValue: (l) => l.source },
          { key: "channel", header: t("القناة", "Channel"), cell: (l) => (l.channel ? describeTag(`src:${l.channel}`, lang).label : "—"), exportValue: (l) => l.channel },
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
