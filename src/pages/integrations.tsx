import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PagedList } from "@/components/ui/paged-list";
import { Alert, Button, Card, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { crm, crmKeys, type InboundEvent, type InboundPage, type Json } from "@/lib/api/crm";
import { useAuth, useCan } from "@/lib/auth/store";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { webhooks } from "@/lib/api/webhooks";
import { GoogleHostsCard } from "@/features/meetings/google-hosts";
import { JsonView, KeyValues, StatusBadge } from "@/features/crm/ui";

type Pending = { kind: "setup" | "ac" | "reconcile"; preview?: Json };

export default function IntegrationsPage() {
  const t = useT();
  const client = useQueryClient();
  const kind = useAuth((s) => s.kind) ?? "prod";
  const canManage = useCan("integrations.manage");
  // Replaying a CRM webhook exists on b2b_backend only (webhooks hub); AC signals are never replayed.
  const canSeeMeetings = useCan("meetings.view");
  const canManageMeetings = useCan("meetings.manage");
  const canReplay = useCan("webhooks.manage") && kind === "b2b";
  const replay = useMutation({
    mutationFn: (id: string) => webhooks.replay(id),
    onSuccess: () => {
      setResult({ title: t("أُعيد الحدث للطابور", "Event queued again"), data: { note: t("تُعاد معالجته خلال دقيقتين.", "It is routed again within a couple of minutes.") } });
      void client.invalidateQueries({ queryKey: crmKeys.inbound });
    },
  });
  const [result, setResult] = useState<{ title: string; data: Json } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [health, setHealth] = useState<InboundPage["last_24h"]>([]);

  const provider = useQuery({ queryKey: [...crmKeys.provider, kind], queryFn: () => crm.providerStatus(kind) });
  const ac = useQuery({ queryKey: crmKeys.ac, queryFn: crm.acStatus, retry: false });

  const run = useMutation({
    mutationFn: async (p: { kind: Pending["kind"]; dry: boolean }) =>
      p.kind === "setup" ? crm.ensureSetup(p.dry) : p.kind === "ac" ? crm.acSetup() : crm.reconcile(),
    onSuccess: (data, p) => {
      const titles = { setup: t("تجهيز Bitrix", "Bitrix setup"), ac: t("تجهيز ActiveCampaign", "ActiveCampaign setup"), reconcile: t("المطابقة", "Reconcile") };
      if (p.kind === "setup" && p.dry) {
        setPending({ kind: "setup", preview: data });
        return;
      }
      setPending(null);
      setResult({ title: `${titles[p.kind]}${p.dry ? ` (${t("تجربة", "dry run")})` : ""}`, data });
      void client.invalidateQueries({ queryKey: crmKeys.ac });
      void client.invalidateQueries({ queryKey: crmKeys.provider });
    },
  });

  return (
    <>
      <PageHead
        title={t("التكاملات", "Integrations")}
        sub={t("Bitrix وActiveCampaign وGoogle Meet وصحة الـ webhooks", "Bitrix, ActiveCampaign, Google Meet and webhook health")}
        actions={
          canManage ? (
            <div className="b2b-toolbar" style={{ margin: 0 }}>
              <Button kind="soft" icon="refresh" label={t("مطابقة الآن", "Reconcile now")} onClick={() => setPending({ kind: "reconcile" })} />
              <Button kind="soft" icon="check" label={t("فحص تجهيز Bitrix", "Check Bitrix setup")} disabled={run.isPending} onClick={() => run.mutate({ kind: "setup", dry: true })} />
            </div>
          ) : null
        }
      />
      <ErrorAlert error={run.error ?? replay.error} />
      {result ? (
        <Alert kind="success" title={result.title}>
          <JsonView value={result.data} />
        </Alert>
      ) : null}

      <div className="b2b-grid b2b-grid--2">
        <Card title={kind === "b2b" ? t("مزود CRM", "CRM provider") : "Bitrix24"}>
          {provider.isLoading ? <Loading /> : <ErrorAlert error={provider.error} />}
          <KeyValues data={provider.data} />
        </Card>
        <Card
          title="ActiveCampaign"
          actions={canManage ? <Button kind="ghost" sm icon="settings" label={t("تجهيز الحقول والأحداث", "Ensure fields & events")} onClick={() => setPending({ kind: "ac" })} /> : null}
        >
          {ac.isLoading ? <Loading /> : <ErrorAlert error={ac.error} title={t("ActiveCampaign غير متاح", "ActiveCampaign unavailable")} />}
          <KeyValues data={ac.data} />
        </Card>
      </div>

      {canSeeMeetings ? <GoogleHostsCard canManage={canManageMeetings} /> : null}

      <Card title={t("صحة الـ webhooks (آخر 24 ساعة)", "Webhook health (last 24 h)")} className="b2b-section">
        {health.length ? (
          <table className="ma-table">
            <thead><tr><th>{t("المصدر", "Source")}</th><th>{t("الحالة", "Status")}</th><th>{t("العدد", "Count")}</th><th>{t("آخر استلام", "Last received")}</th></tr></thead>
            <tbody>
              {health.map((h) => (
                <tr key={`${h.source}:${h.status}`}>
                  <td>{h.source}</td><td><StatusBadge status={h.status} /></td><td className="ma-num">{formatNumber(h.count)}</td>
                  <td>{h.last_received_at ? formatDateTime(h.last_received_at) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="b2b-muted">{t("لا أحداث خلال 24 ساعة.", "No events in the last 24 h.")}</p>}
      </Card>

      <div className="b2b-section">
        <PagedList<InboundEvent>
          queryKeyBase={crmKeys.inbound}
          fetchPage={async (p) => {
            const page = await crm.inbound({ offset: p.offset, limit: p.limit, ...p.filters });
            setHealth(page.last_24h);
            return page;
          }}
          refreshOnFocus
          filters={[
            { key: "source", label: t("المصدر", "Source"), options: ["bitrix", "activecampaign", "sendpulse", "calendly"].map((v) => ({ value: v, label: v })) },
            { key: "status", label: t("الحالة", "Status"), options: ["received", "processed", "failed", "ignored"].map((v) => ({ value: v, label: v })) },
          ]}
          columns={[
            { key: "received_at", header: t("الاستلام", "Received"), cell: (e) => formatDateTime(e.received_at), exportValue: (e) => e.received_at, exportKind: "datetime" },
            { key: "source", header: t("المصدر", "Source"), cell: (e) => e.source },
            { key: "event_type", header: t("الحدث", "Event"), cell: (e) => <span className="b2b-mono">{e.event_type}</span> },
            { key: "entity", header: t("الكيان", "Entity"), cell: (e) => <span className="b2b-mono">{e.entity_type} {e.entity_id}</span>, exportValue: (e) => `${e.entity_type} ${e.entity_id}` },
            { key: "status", header: t("الحالة", "Status"), cell: (e) => <StatusBadge status={e.status} />, exportValue: (e) => e.status },
            { key: "attempts", header: t("المحاولات", "Attempts"), align: "end", cell: (e) => e.attempts },
            { key: "error", header: t("الخطأ", "Error"), cell: (e) => (e.error ? <span style={{ color: "var(--danger)" }}>{e.error}</span> : "—") },
            ...(canReplay
              ? [{
                  key: "replay",
                  header: "",
                  cell: (e: InboundEvent) =>
                    e.source !== "activecampaign" ? (
                      <Button kind="ghost" sm icon="refresh" label={t("إعادة المعالجة", "Replay")} disabled={replay.isPending} onClick={() => replay.mutate(e.event_id)} />
                    ) : null,
                  exportValue: () => "",
                }]
              : []),
          ]}
          exportConfig={{ filename: "inbound-events", title: t("أحداث الـ webhooks", "Inbound events"), fetchSize: 200 }}
          empty={t("لا أحداث.", "No events.")}
        />
      </div>

      <ConfirmModal
        open={pending?.kind === "reconcile"}
        onOpenChange={(o) => !o && setPending(null)}
        tone="primary"
        title={t("مطابقة مع Bitrix الآن؟", "Reconcile with Bitrix now?")}
        message={t("يقرأ العملاء والصفقات المتغيرة ويبدأ أو ينبه رحلاتها.", "Reads changed leads and deals and starts or wakes their journeys.")}
        confirmLabel={t("مطابقة", "Reconcile")}
        loading={run.isPending}
        onConfirm={() => run.mutate({ kind: "reconcile", dry: false })}
      />
      <ConfirmModal
        open={pending?.kind === "ac"}
        onOpenChange={(o) => !o && setPending(null)}
        tone="primary"
        title={t("تجهيز ActiveCampaign؟", "Set up ActiveCampaign?")}
        message={t("يُنشئ الحقول الناقصة ويفعّل تتبع الأحداث. آمن للتكرار.", "Creates missing fields and turns event tracking on. Safe to repeat.")}
        confirmLabel={t("تجهيز", "Set up")}
        loading={run.isPending}
        onConfirm={() => run.mutate({ kind: "ac", dry: false })}
      />
      <ConfirmModal
        open={pending?.kind === "setup"}
        onOpenChange={(o) => !o && setPending(null)}
        tone="warning"
        title={t("تطبيق تجهيز Bitrix؟", "Apply the Bitrix setup?")}
        message={<><p>{t("هذا ما سيتغير في Bitrix:", "This is what changes in Bitrix:")}</p><JsonView value={pending?.preview} /></>}
        confirmLabel={t("تطبيق", "Apply")}
        loading={run.isPending}
        onConfirm={() => run.mutate({ kind: "setup", dry: false })}
      />
    </>
  );
}
