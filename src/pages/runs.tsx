import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";

import { PagedList } from "@/components/ui/paged-list";
import { Button, ErrorAlert, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { crm, crmKeys, type Run, type StepFeedItem } from "@/lib/api/crm";
import { useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { CHANNEL_LABELS } from "@/features/crm/labels";
import { Seg, ShortId, StatusBadge } from "@/features/crm/ui";

type AutomationsPayload = { automations?: { key: string; title: string }[] };

/** Marketing automation runs (cancel) and the CRM step feed (every message and action the journeys took). */
export default function RunsPage() {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const canAct = useCan("flows.edit");
  const [params] = useSearchParams();
  const [view, setView] = useState<"runs" | "steps">(params.get("view") === "steps" ? "steps" : "runs");
  const [cancel, setCancel] = useState<Run | null>(null);
  const automations = useQuery({ queryKey: crmKeys.automations, queryFn: crm.automations });
  const autoList = ((automations.data as AutomationsPayload | undefined)?.automations ?? []).map((a) => ({ value: a.key, label: a.title || a.key }));

  const stop = useMutation({
    mutationFn: (id: string) => crm.cancelRun(id),
    onSuccess: () => {
      setCancel(null);
      void client.invalidateQueries({ queryKey: crmKeys.runs });
    },
  });

  return (
    <>
      <PageHead
        title={t("التشغيلات", "Runs")}
        sub={t("ما نفذته الرحلات والأتمتة فعلًا", "What journeys and automations actually did")}
        actions={<Seg value={view} onChange={setView} label={t("العرض", "View")} options={[{ value: "runs", label: t("أتمتة تسويقية", "Marketing runs") }, { value: "steps", label: t("خطوات الرحلات", "Journey steps") }]} />}
      />
      {view === "runs" ? (
        <PagedList<Run>
          key="runs"
          queryKeyBase={crmKeys.runs}
          fetchPage={(p) => crm.runs({ offset: p.offset, limit: p.limit, ...p.filters })}
          refreshOnFocus
          filters={[
            { key: "automation", label: t("الأتمتة", "Automation"), options: autoList },
            {
              key: "status",
              label: t("الحالة", "Status"),
              options: [
                { value: "running", label: t("قيد التشغيل", "Running") },
                { value: "completed", label: t("مكتملة", "Completed") },
                { value: "cancelled", label: t("أُلغيت", "Cancelled") },
                { value: "failed", label: t("فشلت", "Failed") },
              ],
            },
          ]}
          columns={[
            { key: "started_at", header: t("بدأ", "Started"), cell: (r) => formatDateTime(r.started_at), exportValue: (r) => r.started_at, exportKind: "datetime" },
            { key: "automation", header: t("الأتمتة", "Automation"), cell: (r) => autoList.find((a) => a.value === r.automation)?.label ?? r.automation },
            { key: "email", header: t("جهة الاتصال", "Contact"), cell: (r) => (r.lead_id ? <Link to={`/pipeline/${r.lead_id}`}>{r.company || r.email}</Link> : r.company || r.email || "—"), exportValue: (r) => r.email },
            { key: "status", header: t("الحالة", "Status"), cell: (r) => <StatusBadge status={r.status} />, exportValue: (r) => r.status },
            { key: "current_step", header: t("الخطوة", "Step"), cell: (r) => <span className="b2b-mono">{r.current_step ?? "—"}</span> },
            { key: "detail", header: t("تفاصيل", "Detail"), cell: (r) => <span className="b2b-muted">{r.detail ?? ""}</span> },
            { key: "updated_at", header: t("آخر تحديث", "Updated"), cell: (r) => formatDateTime(r.updated_at) },
            ...(canAct
              ? [{ key: "actions", header: "", exportable: false, cell: (r: Run) => (r.status === "running" ? <Button kind="ghost" sm icon="x" label={t("إيقاف", "Stop")} onClick={() => setCancel(r)} /> : null) }]
              : []),
          ]}
          exportConfig={{ filename: "marketing-runs", title: t("تشغيلات الأتمتة", "Marketing runs"), fetchSize: 200 }}
          empty={t("لا توجد تشغيلات.", "No runs.")}
        />
      ) : (
        <PagedList<StepFeedItem>
          key="steps"
          queryKeyBase={crmKeys.steps}
          fetchPage={(p) => crm.steps({ offset: p.offset, limit: p.limit, ...p.filters })}
          refreshOnFocus
          filters={[
            { key: "kind", label: t("النوع", "Kind"), options: ["lead", "deal", "journey", "sequence", "nurture", "marketing"].map((v) => ({ value: v, label: v })) },
            { key: "action", label: t("الإجراء", "Action"), options: [{ value: "email", label: t("بريد", "Email") }, { value: "whatsapp", label: t("واتساب", "WhatsApp") }, { value: "task", label: t("مهمة", "Task") }, { value: "tag", label: t("وسم", "Tag") }] },
            { key: "status", label: t("الحالة", "Status"), options: ["succeeded", "failed", "skipped", "pending"].map((v) => ({ value: v, label: v })) },
          ]}
          columns={[
            { key: "created_at", header: t("التاريخ", "When"), cell: (s) => formatDateTime(s.executed_at ?? s.created_at), exportValue: (s) => s.executed_at ?? s.created_at, exportKind: "datetime" },
            { key: "who", header: t("العميل", "Lead"), cell: (s) => (s.lead_id ? <Link to={`/pipeline/${s.lead_id}`}>{s.company || s.full_name || s.lead_id}</Link> : <ShortId value={s.bitrix_entity_id ?? s.workflow_id} />), exportValue: (s) => s.company || s.full_name },
            { key: "workflow_kind", header: t("النوع", "Kind"), cell: (s) => s.workflow_kind },
            { key: "step_key", header: t("الخطوة", "Step"), cell: (s) => <span className="b2b-mono">{s.step_key}</span> },
            { key: "action", header: t("الإجراء", "Action"), cell: (s) => CHANNEL_LABELS[s.action]?.[lang] ?? s.action },
            { key: "status", header: t("الحالة", "Status"), cell: (s) => <StatusBadge status={s.status} />, exportValue: (s) => s.status },
            { key: "error", header: t("الخطأ / التفاصيل", "Error / detail"), cell: (s) => (s.error ? <span style={{ color: "var(--danger)" }}>{s.error}</span> : <span className="b2b-muted">{s.detail ?? ""}</span>), exportValue: (s) => s.error ?? s.detail },
          ]}
          exportConfig={{ filename: "journey-steps", title: t("خطوات الرحلات", "Journey steps"), fetchSize: 200 }}
          empty={t("لا توجد خطوات.", "No steps.")}
        />
      )}

      <ConfirmModal
        open={Boolean(cancel)}
        onOpenChange={(o) => !o && setCancel(null)}
        tone="danger"
        title={t("إيقاف هذا التشغيل؟", "Stop this run?")}
        message={t("لن تُرسل باقي رسائل هذه الأتمتة لجهة الاتصال.", "The rest of this automation won't be sent to the contact.")}
        confirmLabel={t("إيقاف", "Stop")}
        loading={stop.isPending}
        onConfirm={() => cancel && stop.mutate(cancel.workflow_id)}
      />
      <ErrorAlert error={stop.error} />
    </>
  );
}
