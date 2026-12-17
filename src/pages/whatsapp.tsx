import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, ErrorAlert, Field, FormActions, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { crm, crmKeys, type Json } from "@/lib/api/crm";
import { useT } from "@/lib/i18n";
import { useAuth, useCan } from "@/lib/auth/store";
import { JsonView, KeyValues } from "@/features/crm/ui";
import { MessagesCard } from "@/features/whatsapp/messages-card";
import { OtherTemplatesCard } from "@/features/whatsapp/other-templates-card";

type TemplateRow = { message: string; template: string; language: string; category: string; status: string | null; variables: string[]; has_draft: boolean; ready: boolean; problems: string[] };
type TemplatesOut = { messages: TemplateRow[]; ready: number; total: number; other_templates_on_bot: Json[] };

export default function WhatsAppPage() {
  const t = useT();
  const client = useQueryClient();
  const canManage = useCan("messaging.manage");
  const editable = useAuth((state) => state.kind) === "b2b"; // text editing exists on b2b_backend only
  const [refresh, setRefresh] = useState(false);
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("lead_welcome");
  const [lookup, setLookup] = useState("");
  const [submitResult, setSubmitResult] = useState<Json | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const status = useQuery({ queryKey: crmKeys.whatsappStatus, queryFn: crm.whatsappStatus });
  const templates = useQuery({ queryKey: [...crmKeys.whatsappTemplates, refresh], queryFn: () => crm.whatsappTemplates(refresh) as Promise<TemplatesOut> });
  const contact = useQuery({ queryKey: ["crm", "whatsapp", "contact", lookup], queryFn: () => crm.whatsappContact(lookup), enabled: Boolean(lookup) });
  const test = useMutation({ mutationFn: () => crm.whatsappTest({ phone, message }) });
  const submit = useMutation({
    mutationFn: (dry_run: boolean) => crm.whatsappSubmit({ dry_run }),
    onSuccess: (out) => {
      setSubmitResult(out);
      setConfirmSubmit(false);
      void client.invalidateQueries({ queryKey: crmKeys.whatsappTemplates });
    },
  });

  const tpl = templates.data as TemplatesOut | undefined;
  const s = status.data;

  return (
    <>
      <PageHead title={t("واتساب", "WhatsApp")} sub={t("SendPulse: البوت، القوالب وموافقات Meta", "SendPulse: bot, templates and Meta approvals")} />
      {editable ? <MessagesCard canEdit={canManage} /> : null}
      <div className="b2b-grid b2b-grid--2 b2b-section">
        <Card title={t("الحالة", "Status")}>
          {status.isLoading ? <Loading /> : <ErrorAlert error={status.error} />}
          {s ? (
            <>
              <p>
                <Badge def={s.enabled ? { label: { ar: "الإرسال مفعّل", en: "Sending on" }, tone: "success" } : { label: { ar: "الإرسال متوقف", en: "Sending off" }, tone: "warning" }} />{" "}
                {s.test_recipients_only ? <Badge def={{ label: { ar: "مستلمو الاختبار فقط", en: "Test recipients only" }, tone: "info" }} /> : null}
              </p>
              <KeyValues data={s} />
            </>
          ) : null}
        </Card>

        <div className="b2b-grid">
          {canManage ? (
            <Card title={t("رسالة تجريبية", "Test message")}>
              <form className="ma-form" onSubmit={(e) => { e.preventDefault(); test.mutate(); }}>
                <Field id="wa-phone" label={t("الهاتف (من CRM_TEST_RECIPIENTS)", "Phone (in CRM_TEST_RECIPIENTS)")} value={phone} onChange={setPhone} required dir="ltr" />
                <Field id="wa-message" label={t("الرسالة", "Message")} value={message} onChange={setMessage}
                  options={(tpl?.messages ?? [{ message: "lead_welcome" }]).map((m) => [m.message, m.message] as [string, string])} />
                <FormActions><Button kind="primary" type="submit" icon="send" label={t("إرسال", "Send")} disabled={test.isPending || phone.length < 8} /></FormActions>
              </form>
              <ErrorAlert error={test.error} />
              {test.data ? <Alert kind="success" title={t("أُرسلت", "Sent")}><span className="b2b-mono">{String(test.data.template ?? "")}</span></Alert> : null}
            </Card>
          ) : null}
          <Card title={t("بحث عن جهة اتصال", "Contact lookup")}>
            <form className="b2b-toolbar" onSubmit={(e) => { e.preventDefault(); setLookup(String(new FormData(e.currentTarget).get("phone") ?? "").trim()); }}>
              <input className="ma-input" name="phone" placeholder="+9665…" dir="ltr" aria-label={t("الهاتف", "Phone")} />
              <Button kind="soft" type="submit" icon="search" label={t("بحث", "Look up")} />
            </form>
            {contact.isLoading ? <Loading /> : <ErrorAlert error={contact.error} />}
            {contact.data ? <JsonView value={contact.data} /> : null}
          </Card>
        </div>
      </div>

      <Card
        title={tpl ? t(`القوالب: ${tpl.ready} من ${tpl.total} جاهزة`, `Templates: ${tpl.ready} of ${tpl.total} ready`) : t("القوالب", "Templates")}
        className="b2b-section"
        flush
        actions={
          <div className="b2b-toolbar" style={{ margin: 0 }}>
            <Button kind="ghost" sm icon="refresh" label={t("تحديث من Meta", "Refresh from Meta")} onClick={() => { setRefresh(true); void templates.refetch(); }} />
            {canManage ? <Button kind="soft" sm icon="upload" label={t("تقديم المسودات (تجربة)", "Submit drafts (dry run)")} disabled={submit.isPending} onClick={() => submit.mutate(true)} /> : null}
          </div>
        }
      >
        {templates.isLoading ? <Loading /> : <ErrorAlert error={templates.error ?? submit.error} />}
        {submitResult ? (
          <div style={{ padding: "var(--space-4)" }}>
            <Alert kind={submitResult.dry_run ? "info" : "success"} title={submitResult.dry_run ? t("نتيجة التجربة", "Dry run") : t("تم التقديم", "Submitted")}>
              <JsonView value={submitResult.results} />
              {submitResult.dry_run && canManage ? (
                <FormActions><Button kind="primary" sm icon="send" label={t("تقديم فعلي إلى Meta", "Submit to Meta")} onClick={() => setConfirmSubmit(true)} /></FormActions>
              ) : null}
            </Alert>
          </div>
        ) : null}
        {tpl ? (
          <table className="ma-table">
            <thead>
              <tr><th>{t("الرسالة", "Message")}</th><th>{t("القالب", "Template")}</th><th>{t("الحالة", "Status")}</th><th>{t("المتغيرات", "Variables")}</th><th>{t("المشاكل", "Problems")}</th></tr>
            </thead>
            <tbody>
              {tpl.messages.map((m) => (
                <tr key={m.message}>
                  <td className="b2b-mono">{m.message}</td>
                  <td><span className="b2b-mono">{m.template}</span> <span className="b2b-muted">{m.language} · {m.category}</span></td>
                  <td><Badge def={m.ready ? { label: { ar: "جاهز", en: "Ready" }, tone: "success" } : { label: { ar: m.status ?? "مفقود", en: m.status ?? "Missing" }, tone: "warning" }} /></td>
                  <td className="b2b-mono">{m.variables.join(", ") || "—"}</td>
                  <td>{m.problems.length ? <span style={{ color: "var(--warning)" }}>{m.problems.join("; ")}</span> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>

      {editable ? <OtherTemplatesCard /> : null}

      <ConfirmModal
        open={confirmSubmit}
        onOpenChange={setConfirmSubmit}
        tone="warning"
        title={t("تقديم المسودات إلى Meta؟", "Submit drafts to Meta?")}
        message={t("تُرسل القوالب المفقودة للموافقة (دقائق إلى 24 ساعة). القوالب الموجودة لا تُعاد. إذا رفضت Meta قالبًا يصل بريد إلى مديري الحساب.", "Missing templates go to Meta for approval (minutes to 24 h). Existing ones are never resubmitted. If Meta rejects one, the account's managers get an email.")}
        confirmLabel={t("تقديم", "Submit")}
        loading={submit.isPending}
        onConfirm={() => submit.mutate(false)}
      />
    </>
  );
}
