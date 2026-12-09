import { useQuery } from "@tanstack/react-query";

import { Badge, Card, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { crm, crmKeys, type Json } from "@/lib/api/crm";
import { useT } from "@/lib/i18n";

export default function EmailSendersPage() {
  const t = useT();
  const status = useQuery({ queryKey: crmKeys.emailStatus, queryFn: crm.emailStatus });
  const s = status.data;
  const senders = (Array.isArray(s?.senders) ? s.senders : []) as Json[];

  return (
    <>
      <PageHead title={t("مرسلو البريد", "Email senders")} sub={t("جاهزية SMTP في SendPulse ومن يرسل رسائل الرحلات", "SendPulse SMTP readiness and who sends journey email")} />
      <Card>
        {status.isLoading ? <Loading /> : <ErrorAlert error={status.error} />}
        {s ? (
          <dl className="ma-dl">
            <dt>{t("المزود", "Provider")}</dt><dd className="b2b-mono">{String(s.provider ?? "—")}</dd>
            <dt>SMTP</dt><dd><Badge def={s.smtp_activated ? { label: { ar: "مفعّل", en: "Activated" }, tone: "success" } : { label: { ar: "غير مفعّل", en: "Not activated" }, tone: "warning" }} /></dd>
            <dt>{t("المرسل", "From")}</dt><dd className="b2b-mono">{String(s.from ?? "—")}</dd>
            <dt>{t("مسموح عبر SMTP", "Allowed for SMTP")}</dt><dd><Badge def={s.from_allowed_for_smtp ? { label: { ar: "نعم", en: "Yes" }, tone: "success" } : { label: { ar: "لا", en: "No" }, tone: "warning" }} /></dd>
            <dt>{t("البديل", "Fallback")}</dt><dd>{String(s.fallback ?? "—")}</dd>
          </dl>
        ) : null}
      </Card>
      {senders.length ? (
        <Card title={t("المرسلون", "Senders")} className="b2b-section" flush>
          <table className="ma-table">
            <thead><tr><th>{t("البريد", "Email")}</th><th>{t("الاسم", "Name")}</th><th>{t("الحالة", "Status")}</th><th>SMTP</th></tr></thead>
            <tbody>
              {senders.map((x, i) => (
                <tr key={String(x.email ?? i)}>
                  <td className="b2b-mono">{String(x.email ?? "")}</td>
                  <td>{String(x.name ?? "—")}</td>
                  <td>{String(x.status ?? "—")}</td>
                  <td>{x.is_allowed_for_smtp ? "✓" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
    </>
  );
}
