import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PagedList } from "@/components/ui/paged-list";
import { Badge, Button, Card, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { toast } from "@/components/ui/toast";
import { crm, crmKeys, type FormSubmission, type Json } from "@/lib/api/crm";
import { useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { StatusBadge } from "@/features/crm/ui";

type FormDef = { form_key: string; title?: string; webhook_path?: string; notify?: string[]; fallback?: string[]; forward_url?: string | null; secret_configured?: boolean };

export default function FormsPage() {
  const t = useT();
  const client = useQueryClient();
  const canAct = useCan("pipeline.act");
  const [resend, setResend] = useState<FormSubmission | null>(null);
  const forms = useQuery({ queryKey: crmKeys.forms, queryFn: crm.forms });
  const list = (Array.isArray(forms.data) ? forms.data : []) as FormDef[];

  const notify = useMutation({
    mutationFn: (id: string) => crm.renotify(id),
    onSuccess: (out: Json) => {
      toast.success(t("أُعيد إرسال الإشعار", "Notification re-sent"), String(out.status ?? ""));
      setResend(null);
      void client.invalidateQueries({ queryKey: crmKeys.formSubmissions });
    },
  });

  return (
    <>
      <PageHead title={t("النماذج", "Forms")} sub={t("نماذج الموقع وإشعارات فريق المبيعات", "Site forms and sales-team notifications")} />
      <Card title={t("النماذج المهيأة", "Configured forms")} flush>
        {forms.isLoading ? <Loading /> : <ErrorAlert error={forms.error} />}
        {list.length ? (
          <table className="ma-table">
            <thead>
              <tr><th>{t("النموذج", "Form")}</th><th>Webhook</th><th>{t("يُرسل إلى", "Notifies")}</th><th>{t("السر", "Secret")}</th></tr>
            </thead>
            <tbody>
              {list.map((f) => (
                <tr key={f.form_key}>
                  <td><strong>{f.title ?? f.form_key}</strong> <span className="b2b-mono b2b-muted">{f.form_key}</span></td>
                  <td className="b2b-mono">{f.webhook_path ?? "—"}</td>
                  <td>{[...(f.notify ?? []), ...(f.fallback ?? []).map((x) => `${x} (${t("احتياطي", "fallback")})`)].join(", ") || "—"}</td>
                  <td>
                    <Badge def={f.secret_configured ? { label: { ar: "مضبوط", en: "Set" }, tone: "success" } : { label: { ar: "غير مضبوط", en: "Missing" }, tone: "warning" }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>

      <div className="b2b-section">
        <PagedList<FormSubmission>
          queryKeyBase={crmKeys.formSubmissions}
          fetchPage={(p) => crm.formSubmissions({ offset: p.offset, limit: p.limit, ...p.filters })}
          filters={list.length ? [{ key: "form_key", label: t("النموذج", "Form"), options: list.map((f) => ({ value: f.form_key, label: f.title ?? f.form_key })) }] : undefined}
          refreshOnFocus
          columns={[
            { key: "created_at", header: t("التاريخ", "Received"), cell: (r) => formatDateTime(r.created_at), exportValue: (r) => r.created_at, exportKind: "datetime" },
            { key: "form_key", header: t("النموذج", "Form"), cell: (r) => <span className="b2b-mono">{r.form_key}</span> },
            { key: "full_name", header: t("الاسم", "Name"), cell: (r) => r.full_name ?? "—" },
            { key: "company", header: t("الشركة", "Company"), cell: (r) => r.company ?? "—" },
            { key: "email", header: t("البريد", "Email"), cell: (r) => <span className="b2b-mono">{r.email ?? "—"}</span>, exportValue: (r) => r.email },
            { key: "phone", header: t("الهاتف", "Phone"), cell: (r) => <span className="b2b-mono">{r.phone ?? "—"}</span>, exportValue: (r) => r.phone },
            { key: "status", header: t("الإشعار", "Notification"), cell: (r) => <span title={r.last_error ?? r.notified_to ?? ""}><StatusBadge status={r.status} /></span>, exportValue: (r) => r.status },
            { key: "bitrix_lead_id", header: "Bitrix", cell: (r) => <span className="b2b-mono">{r.bitrix_lead_id ?? "—"}</span> },
            ...(canAct
              ? [{ key: "actions", header: "", exportable: false, cell: (r: FormSubmission) => <Button kind="ghost" sm icon="send" label={t("إعادة الإشعار", "Re-notify")} onClick={() => setResend(r)} /> }]
              : []),
          ]}
          exportConfig={{ filename: "form-submissions", title: t("طلبات النماذج", "Form submissions"), fetchSize: 200 }}
          empty={t("لا توجد طلبات.", "No submissions.")}
        />
      </div>

      <ConfirmModal
        open={Boolean(resend)}
        onOpenChange={(o) => !o && setResend(null)}
        tone="primary"
        title={t("إعادة إرسال الإشعار؟", "Send the notification again?")}
        message={t("يُرسل بريد «طلب جديد» إلى مستلمي النموذج الحاليين.", "Emails the form's current recipients about this submission again.")}
        confirmLabel={t("إرسال", "Send")}
        loading={notify.isPending}
        onConfirm={() => resend && notify.mutate(resend.submission_id)}
      />
      <ErrorAlert error={notify.error} />
    </>
  );
}
