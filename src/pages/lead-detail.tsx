import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { Button, Card, Dl, Empty, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { crm, crmKeys } from "@/lib/api/crm";
import { useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { CHANNEL_LABELS, sourceLabel, stageLabel } from "@/features/crm/labels";
import { tagText } from "@/features/crm/tags";
import { ShortId, StatusBadge, SegmentChips, TagChips } from "@/features/crm/ui";

export default function LeadDetailPage() {
  const t = useT();
  const lang = useLang();
  const { leadId = "" } = useParams();
  const client = useQueryClient();
  const canWrite = useCan("pipeline.act");

  const detail = useQuery({ queryKey: crmKeys.lead(leadId), queryFn: () => crm.lead(leadId), enabled: Boolean(leadId) });
  const wake = useMutation({
    mutationFn: () => crm.wakeLead(leadId),
    onSuccess: () => {
      toast.success(t("تم تنبيه الرحلة لتقرأ Bitrix الآن", "Journey woken: it re-reads Bitrix now"));
      void client.invalidateQueries({ queryKey: crmKeys.lead(leadId) });
    },
  });

  if (detail.isLoading) return <Loading />;
  if (detail.error || !detail.data) return <ErrorAlert error={detail.error ?? t("غير موجود", "Not found")} />;
  const { lead, executions, steps } = detail.data;
  const sorted = [...steps].sort((a, b) => (b.executed_at ?? b.created_at).localeCompare(a.executed_at ?? a.created_at));

  return (
    <>
      <PageHead
        back={{ href: "/pipeline", label: t("مسار العملاء", "Pipeline") }}
        title={lead.company || lead.full_name || lead.email || lead.lead_id}
        status={<StatusBadge status={lead.status} />}
        sub={stageLabel(lead.stage, lang)}
        actions={canWrite ? <Button kind="primary" icon="refresh" label={t("تنبيه الرحلة", "Wake journey")} disabled={wake.isPending} onClick={() => wake.mutate()} /> : null}
      />
      <ErrorAlert error={wake.error} />

      <div className="b2b-grid b2b-grid--2">
        <Card title={t("بيانات العميل", "Lead")}>
          <Dl
            rows={[
              [t("الاسم", "Name"), lead.full_name ?? "—"],
              [t("البريد", "Email"), <span key="email" className="b2b-mono">{lead.email ?? "—"}</span>],
              [t("الهاتف", "Phone"), <span key="phone" className="b2b-mono">{lead.phone ?? "—"}</span>],
              [t("الدولة", "Country"), lead.country_code ?? "—"],
              [t("حجم فريق المبيعات", "Sales team"), lead.sales_employees ?? lead.employees_band ?? "—"],
              [t("المصدر", "Source"), sourceLabel(lead.source, lang)],
              ["UTM", [lead.utm_source, lead.utm_medium, lead.utm_campaign].filter(Boolean).join(" / ") || "—"],
              [t("القناة", "Channel"), lead.channel ? tagText(`src:${lead.channel}`, lang, false) : "—"],
              [t("الشريحة", "Segment"), <SegmentChips key="segments" codes={lead.segments} />],
              [t("إجابات الحجز", "Booking answers"), <TagChips key="tags" tags={lead.segment_tags} />],
              ["Bitrix", <span key="bitrix" className="b2b-mono">{[lead.bitrix_lead_id && `L${lead.bitrix_lead_id}`, lead.bitrix_deal_id && `D${lead.bitrix_deal_id}`].filter(Boolean).join(" · ") || "—"}</span>],
              [t("أُنشئ", "Created"), formatDateTime(lead.created_at)],
              [t("آخر تحديث", "Updated"), formatDateTime(lead.updated_at)],
            ]}
          />
        </Card>

        <Card title={t("الرحلات", "Journeys")}>
          {executions.length ? (
            <div style={{ overflowX: "auto" }}>
            <table className="ma-table">
              <thead>
                <tr><th>{t("النوع", "Kind")}</th><th>{t("المرحلة", "Stage")}</th><th>{t("الخطوة", "Step")}</th><th>{t("الحالة", "Status")}</th><th>{t("التالي", "Next run")}</th></tr>
              </thead>
              <tbody>
                {executions.map((e) => (
                  <tr key={e.workflow_id}>
                    <td title={e.workflow_id}>{e.kind}</td>
                    <td>{stageLabel(e.stage, lang)}</td>
                    <td className="b2b-mono">{e.current_step ?? "—"}</td>
                    <td><StatusBadge status={e.status} /></td>
                    <td style={{ whiteSpace: "nowrap" }}>{e.next_run_at ? formatDateTime(e.next_run_at) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          ) : (
            <Empty text={t("لم تبدأ أي رحلة بعد.", "No journey has started yet.")} />
          )}
        </Card>
      </div>

      <Card title={t("الخط الزمني", "Timeline")} className="b2b-section">
        {sorted.length ? (
          <ol className="b2b-timeline">
            {sorted.map((s) => (
              <li key={`${s.workflow_id}:${s.step_key}`} className="b2b-timeline__item" data-status={s.status}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <strong className="b2b-mono">{s.step_key}</strong>
                  <span className="ma-tag ma-tag--soft">{CHANNEL_LABELS[s.action]?.[lang] ?? s.action}</span>
                  <StatusBadge status={s.status} />
                  <span className="b2b-muted">{formatDateTime(s.executed_at ?? s.created_at)}</span>
                  {s.attempts > 1 ? <span className="b2b-muted">{t(`${s.attempts} محاولات`, `${s.attempts} attempts`)}</span> : null}
                </div>
                {s.detail ? <p className="b2b-muted" style={{ margin: "4px 0 0" }}>{s.detail}</p> : null}
                {s.error ? <p style={{ margin: "4px 0 0", color: "var(--danger)" }}>{s.error}</p> : null}
                {s.provider_reference ? <p className="b2b-muted" style={{ margin: "4px 0 0" }}>{t("مرجع المزود", "Provider ref")}: <ShortId value={s.provider_reference} /></p> : null}
              </li>
            ))}
          </ol>
        ) : (
          <Empty text={t("لا توجد خطوات مسجلة.", "No steps recorded.")} />
        )}
      </Card>
    </>
  );
}
