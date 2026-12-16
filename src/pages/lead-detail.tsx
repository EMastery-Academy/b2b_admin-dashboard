import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Alert, Button, Card, Dl, Empty, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { SelectField } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { crm, crmKeys, type JourneyWorkflow, type MoveResult } from "@/lib/api/crm";
import { useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { CHANNEL_LABELS, sourceLabel, stageLabel } from "@/features/crm/labels";
import { tagText } from "@/features/crm/tags";
import { EditDetailsModal, PipelineModal } from "@/features/crm/record-controls";
import { MeetingCard } from "@/features/meetings/meeting-card";
import { ShortId, StatusBadge, SegmentChips, TagChips } from "@/features/crm/ui";

export default function LeadDetailPage() {
  const t = useT();
  const lang = useLang();
  const { leadId = "" } = useParams();
  const client = useQueryClient();
  const canWrite = useCan("pipeline.act");
  const canSeeMeetings = useCan("meetings.view");
  const canManageMeetings = useCan("meetings.manage");

  const detail = useQuery({ queryKey: crmKeys.lead(leadId), queryFn: () => crm.lead(leadId), enabled: Boolean(leadId) });
  const stageRows = useQuery({ queryKey: crmKeys.stages, queryFn: crm.stages, staleTime: 60_000 });
  const deleted = detail.data?.lead.status === "deleted";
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
        sub={[
          stageRows.data?.find((row) => row.entity_type === "lead" && row.bitrix_stage_id === lead.bitrix_status_id)?.name ?? lead.bitrix_status_id,
          stageLabel(lead.stage, lang),
        ].filter(Boolean).join(" · ")}
        actions={canWrite && !deleted ? <Button kind="primary" icon="refresh" label={t("تنبيه الرحلة", "Wake journey")} disabled={wake.isPending} onClick={() => wake.mutate()} /> : null}
      />
      <ErrorAlert error={wake.error} />
      {deleted ? (
        <Alert kind="warning" title={t("حُذف هذا العميل من Bitrix", "This lead was deleted in Bitrix")}>
          {t("لا يظهر في القوائم والأرقام، وتوقفت كل رسائله وأتمتته.", "It is left out of lists and counts, and all its messages and automations stopped.")}
        </Alert>
      ) : null}
      {canWrite && !deleted && lead.bitrix_lead_id ? <LeadControls leadId={leadId} bitrixLeadId={lead.bitrix_lead_id} bitrixDealId={lead.bitrix_deal_id} /> : null}

      {canSeeMeetings && !deleted && lead.bitrix_lead_id ? (
        <MeetingCard leadId={leadId} bitrixLeadId={lead.bitrix_lead_id} bitrixDealId={lead.bitrix_deal_id} canManage={canManageMeetings} />
      ) : null}

      <div className="b2b-grid b2b-grid--2 b2b-section">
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

      <AutomationsCard leadId={leadId} canStop={canWrite && !deleted} />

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

const NONE = "__none__";

/** Move the lead in Bitrix (the journey reacts at once) or mark an unanswered call. */
function LeadControls({ leadId, bitrixLeadId, bitrixDealId }: { leadId: string; bitrixLeadId: number; bitrixDealId: number | null }) {
  const t = useT();
  const client = useQueryClient();
  const [target, setTarget] = useState(NONE);
  const [modal, setModal] = useState<"edit" | "edit_deal" | "convert" | "move" | null>(null);
  const [confirming, setConfirming] = useState<"move" | "no_answer" | null>(null);
  const stages = useQuery({ queryKey: crmKeys.stages, queryFn: crm.stages, staleTime: 60_000 });
  const leadStatuses = (stages.data ?? [])
    .filter((row) => row.entity_type === "lead")
    .sort((a, b) => a.sort_order - b.sort_order);
  const targetName = leadStatuses.find((row) => row.bitrix_stage_id === target)?.name ?? target;

  const done = (r: MoveResult) => {
    setConfirming(null);
    if (r.changed) toast.success(t(`نُقل في Bitrix إلى «${r.to_name ?? r.to}»`, `Moved in Bitrix to "${r.to_name ?? r.to}"`));
    else toast.info(r.detail ?? t("لا تغيير", "No change"));
    window.setTimeout(() => {
      void client.invalidateQueries({ queryKey: crmKeys.lead(leadId) });
      void client.invalidateQueries({ queryKey: crmKeys.journey(leadId) });
    }, 1500);
  };
  const move = useMutation({ mutationFn: () => crm.moveRecord("lead", bitrixLeadId, target), onSuccess: done });
  const noAnswer = useMutation({ mutationFn: () => crm.markNoAnswer(bitrixLeadId), onSuccess: done });

  return (
    <Card
      title={t("تحريك العميل في Bitrix", "Move the lead in Bitrix")}
      className="b2b-section"
      actions={
        <div className="b2b-toolbar" style={{ margin: 0 }}>
          <Button kind="soft" sm icon="edit" label={t("تعديل البيانات", "Edit details")} onClick={() => setModal("edit")} />
          {bitrixDealId ? (
            <>
              <Button kind="soft" sm icon="edit" label={t("تعديل الصفقة", "Edit deal")} onClick={() => setModal("edit_deal")} />
              <Button kind="soft" sm icon="send" label={t("نقل الصفقة لمسار آخر", "Move deal to pipeline")} onClick={() => setModal("move")} />
            </>
          ) : (
            <Button kind="primary" sm icon="plus" label={t("تحويل إلى صفقة", "Convert to deal")} onClick={() => setModal("convert")} />
          )}
        </div>
      }
    >
      <EditDetailsModal entity="lead" bitrixId={bitrixLeadId} leadId={leadId} open={modal === "edit"} onOpenChange={(o) => !o && setModal(null)} />
      {bitrixDealId ? (
        <>
          <EditDetailsModal entity="deal" bitrixId={bitrixDealId} leadId={leadId} open={modal === "edit_deal"} onOpenChange={(o) => !o && setModal(null)} />
          <PipelineModal mode="move" bitrixId={bitrixDealId} leadId={leadId} open={modal === "move"} onOpenChange={(o) => !o && setModal(null)} />
        </>
      ) : (
        <PipelineModal mode="convert" bitrixId={bitrixLeadId} leadId={leadId} open={modal === "convert"} onOpenChange={(o) => !o && setModal(null)} />
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <Button icon="message" label={t("لم يرد على المكالمة", "Call not answered")} disabled={noAnswer.isPending} onClick={() => setConfirming("no_answer")} />
        <span className="b2b-muted">{t("أو انقله إلى:", "or move to:")}</span>
        <SelectField
          label={t("المرحلة", "Stage")}
          value={target}
          onChange={setTarget}
          options={[{ value: NONE, label: t("اختر مرحلة", "Pick a stage") }, ...leadStatuses.map((row) => ({ value: row.bitrix_stage_id, label: row.name ?? row.bitrix_stage_id }))]}
        />
        <Button kind="primary" icon="send" label={t("نقل", "Move")} disabled={target === NONE || move.isPending} onClick={() => setConfirming("move")} />
      </div>
      <p className="b2b-muted" style={{ margin: "8px 0 0" }}>
        {t(
          "«لم يرد» ينقله إلى No Answer 1 ويرسل واتساب «حاولنا نتواصل معك». بعد 24 ساعة بلا رد ينتقل إلى No Answer 2، وبعد 7 أيام إلى «متردد / Nurturing».",
          "“Call not answered” moves it to No Answer 1 and sends the “we tried to call you” WhatsApp. After 24 h without an answer it moves to No Answer 2, and 7 days later to “متردد / Nurturing”.",
        )}
      </p>
      <ErrorAlert error={move.error ?? noAnswer.error} />
      <ConfirmModal
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        tone="warning"
        title={confirming === "no_answer" ? t("تسجيل «لم يرد»؟", "Mark the call as not answered?") : t(`نقل العميل إلى «${targetName}»؟`, `Move the lead to "${targetName}"?`)}
        message={
          confirming === "no_answer"
            ? t("يُنقل إلى No Answer 1 في Bitrix وتُرسل له رسالة واتساب الآن.", "It moves to No Answer 1 in Bitrix and gets the WhatsApp now.")
            : t("يتغير في Bitrix، وتتفاعل الرحلة فورًا كما لو نقله المندوب (قد تُرسل رسائل).", "It changes in Bitrix and the journey reacts at once, as when a rep moves it (messages may go out).")
        }
        confirmLabel={t("تأكيد", "Confirm")}
        loading={move.isPending || noAnswer.isPending}
        onConfirm={() => (confirming === "no_answer" ? noAnswer.mutate() : move.mutate())}
      />
    </Card>
  );
}

const KIND_LABELS: Record<string, { ar: string; en: string }> = {
  lead: { ar: "رحلة العميل", en: "Lead journey" },
  sequence: { ar: "تسلسل رسائل", en: "Message sequence" },
  nurture: { ar: "رعاية", en: "Nurture" },
  deal: { ar: "رحلة الصفقة", en: "Deal journey" },
};

/** Every automation of the lead with its live Temporal status; running ones can be stopped. */
function AutomationsCard({ leadId, canStop }: { leadId: string; canStop: boolean }) {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const [stopping, setStopping] = useState<string[] | null>(null);
  const journey = useQuery({ queryKey: crmKeys.journey(leadId), queryFn: () => crm.leadJourney(leadId), refetchInterval: 30_000 });
  const stages = useQuery({ queryKey: crmKeys.stages, queryFn: crm.stages, staleTime: 60_000 });
  const statusName = (id: string) => stages.data?.find((row) => row.entity_type === "lead" && row.bitrix_stage_id === id)?.name ?? id;
  const stop = useMutation({
    mutationFn: (ids: string[]) => crm.stopJourney(leadId, ids),
    onSuccess: (r) => {
      setStopping(null);
      toast.success(t(`أُوقفت ${r.stopped.length} أتمتة`, `Stopped ${r.stopped.length} automation(s)`));
      window.setTimeout(() => void client.invalidateQueries({ queryKey: crmKeys.journey(leadId) }), 1500);
    },
  });
  const rows: JourneyWorkflow[] = journey.data?.workflows ?? [];
  const running = rows.filter((w) => w.temporal?.status === "running").map((w) => w.execution.workflow_id);
  const waitingFor = (w: JourneyWorkflow) => {
    const state = w.temporal?.state as Record<string, unknown> | null | undefined;
    const na = state?.no_answer as { status?: string; move_to?: string; move_after_seconds?: number } | null | undefined;
    if (na?.move_to) {
      const name = statusName(na.move_to);
      return t(`سلم «لم يرد»: ينتقل تلقائيًا إلى «${name}» إن لم يرد`, `No-answer ladder: moves to "${name}" if still no answer`);
    }
    return (state?.waiting_for as string | undefined) ?? (state?.step as string | undefined) ?? w.execution.current_step ?? "—";
  };

  return (
    <Card
      title={t("الأتمتة الآن", "Automations, live")}
      className="b2b-section"
      actions={canStop && running.length ? <Button kind="ghost" sm icon="x" label={t("إيقاف الكل", "Stop all")} onClick={() => setStopping(running)} /> : null}
    >
      <ErrorAlert error={journey.error ?? stop.error} />
      {journey.isLoading ? (
        <Loading />
      ) : rows.length ? (
        <div style={{ overflowX: "auto" }}>
          <table className="ma-table">
            <thead>
              <tr><th>{t("النوع", "Kind")}</th><th>{t("الحالة الآن", "Live status")}</th><th>{t("ينتظر", "Waiting for")}</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.execution.workflow_id}>
                  <td title={w.execution.workflow_id}>{KIND_LABELS[w.execution.kind]?.[lang] ?? w.execution.kind}</td>
                  <td><StatusBadge status={w.temporal?.status ?? w.execution.status ?? "—"} /></td>
                  <td className="b2b-mono">{waitingFor(w)}</td>
                  <td>
                    {canStop && w.temporal?.status === "running" ? (
                      <Button kind="ghost" sm icon="x" label={t("إيقاف", "Stop")} onClick={() => setStopping([w.execution.workflow_id])} />
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty text={t("لا توجد أتمتة لهذا العميل.", "No automations for this lead.")} />
      )}
      <ConfirmModal
        open={stopping !== null}
        onOpenChange={(open) => !open && setStopping(null)}
        tone="danger"
        title={t("إيقاف الأتمتة؟", "Stop these automations?")}
        message={t(
          "لن تُرسل رسائل أو مهام أو نقل تلقائي بعد الآن. سجل Bitrix لا يتغير، و«تنبيه الرحلة» يعيد تشغيلها دون تكرار ما أُرسل.",
          "No more messages, tasks or automatic moves. The Bitrix record does not change; “Wake journey” starts it again without repeating what was sent.",
        )}
        confirmLabel={t("إيقاف", "Stop")}
        loading={stop.isPending}
        onConfirm={() => stopping && stop.mutate(stopping)}
      />
    </Card>
  );
}
