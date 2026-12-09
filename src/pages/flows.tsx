import { useQuery } from "@tanstack/react-query";

import { Alert, Badge, Card, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { crm, crmKeys } from "@/lib/api/crm";
import { useLang, useT } from "@/lib/i18n";
import { CHANNEL_LABELS } from "@/features/crm/labels";

type AutoRow = { key: string; offset_hours: number; action: string; message: string | null; branch: string | null; copy_ready: boolean | null; variants_ready: string[] };
type Automation = { key: string; title: string; running: boolean; stop_tags: string[]; stop_intent: number | null; then: string | null; rows: AutoRow[] };
type AutomationsOut = { enabled: boolean; allowlist: string | null; marketing_emails: string; time_scale: number; automations: Automation[] };
type MatrixRow = { row: number; phase: string; anchor: string; offset_minutes: number; channel: string; message: string; tag: string | null };
type MatrixOut = { matrix_only: boolean; email_provider: string; bitrix_mode: string; time_scale: number; rows: MatrixRow[] };

function offsetLabel(minutes: number, t: (ar: string, en?: string) => string): string {
  const sign = minutes < 0 ? "−" : "+";
  const m = Math.abs(minutes);
  if (m === 0) return t("فورًا", "at once");
  if (m % 1440 === 0) return `${sign}${m / 1440}${t("ي", "d")}`;
  if (m % 60 === 0) return `${sign}${m / 60}${t("س", "h")}`;
  return `${sign}${m}${t("د", "m")}`;
}

/**
 * Phase 1: the built-in journeys read-only (matrix + 9 marketing automations) with switches and copy
 * readiness. The visual builder (custom flows) lands in phase 4.
 */
export default function FlowsPage() {
  const t = useT();
  const lang = useLang();
  const autos = useQuery({ queryKey: crmKeys.automations, queryFn: () => crm.automations() as Promise<AutomationsOut> });
  const matrix = useQuery({ queryKey: crmKeys.matrix, queryFn: () => crm.matrix() as Promise<MatrixOut> });
  const a = autos.data as AutomationsOut | undefined;
  const m = matrix.data as MatrixOut | undefined;

  return (
    <>
      <PageHead title={t("الأتمتة", "Automations")} sub={t("الرحلات المدمجة كما تعمل الآن. منشئ التدفقات المرئي في المرحلة 4.", "Built-in journeys as they run now. The visual flow builder comes in phase 4.")} />

      <Card title={t("الأتمتة التسويقية", "Marketing automations")}>
        {autos.isLoading ? <Loading /> : <ErrorAlert error={autos.error} />}
        {a ? (
          <>
            <p className="b2b-muted">
              {t("الحالة العامة", "Master switch")}: <Badge def={a.enabled ? { label: { ar: "تعمل", en: "On" }, tone: "success" } : { label: { ar: "متوقفة", en: "Off" }, tone: "warning" }} />
              {" · "}{t("رسائل التسويق", "Marketing emails")}: <span className="b2b-mono">{a.marketing_emails}</span>
              {a.time_scale !== 1 ? <> · {t("مقياس الوقت", "Time scale")}: <span className="b2b-mono">{a.time_scale}</span></> : null}
            </p>
            <div className="b2b-grid b2b-grid--2">
              {a.automations.map((auto) => (
                <section key={auto.key} className="ma-panel" style={{ boxShadow: "none" }}>
                  <div className="ma-panel__head">
                    <h3 className="ma-panel__title" style={{ fontSize: 15 }}>{auto.title} <span className="b2b-mono b2b-muted">{auto.key}</span></h3>
                    <Badge def={auto.running ? { label: { ar: "تعمل", en: "Running" }, tone: "success" } : { label: { ar: "متوقفة", en: "Off" }, tone: "neutral" }} />
                  </div>
                  <ol className="b2b-timeline">
                    {auto.rows.map((r, i) => (
                      <li key={`${r.key}:${r.branch ?? ""}:${i}`} className="b2b-timeline__item" data-status={r.copy_ready === false ? "pending" : "succeeded"}>
                        <bdi className="ma-num">+{r.offset_hours}{t("س", "h")}</bdi>{" "}
                        <strong>{CHANNEL_LABELS[r.action]?.[lang] ?? r.action}</strong>{" "}
                        {r.message ? <span className="b2b-mono">{r.message}</span> : null}
                        {r.branch ? <span className="b2b-muted"> · {t("فرع", "branch")} {r.branch}</span> : null}
                        {r.copy_ready === false ? <span style={{ color: "var(--warning)" }}> · {t("النص غير جاهز", "copy not ready")}</span> : null}
                      </li>
                    ))}
                  </ol>
                  <p className="b2b-muted" style={{ marginBlockEnd: 0 }}>
                    {t("تتوقف عند", "Stops on")}: {auto.stop_tags.join(", ") || "—"}
                    {auto.stop_intent ? ` · ${t("اهتمام", "intent")} ≥ ${auto.stop_intent}` : ""}
                    {auto.then ? ` · ${t("ثم", "then")} ${auto.then}` : ""}
                  </p>
                </section>
              ))}
            </div>
          </>
        ) : null}
      </Card>

      <Card title={t("مصفوفة رحلة أكاديمية المبيعات", "Sales Academy journey matrix")} className="b2b-section" flush>
        {matrix.isLoading ? <Loading /> : <ErrorAlert error={matrix.error} />}
        {m ? (
          <>
            {m.matrix_only ? null : <div style={{ padding: "var(--space-4)" }}><Alert kind="info" title={t("المصفوفة ليست الوضع الوحيد", "Matrix is not the only mode")}>{t("الرحلات القديمة ما زالت تعمل بجانبها.", "Legacy journeys still run alongside it.")}</Alert></div>}
            <table className="ma-table">
              <thead>
                <tr><th>#</th><th>{t("المرحلة", "Phase")}</th><th>{t("التوقيت", "When")}</th><th>{t("القناة", "Channel")}</th><th>{t("الرسالة", "Message")}</th><th>{t("الوسم", "Tag")}</th></tr>
              </thead>
              <tbody>
                {m.rows.map((r, i) => (
                  <tr key={`${r.row}:${r.message}:${i}`}>
                    <td className="ma-num">{r.row}</td>
                    <td>{r.phase}</td>
                    <td><span className="b2b-mono">{r.anchor}</span> <bdi>{offsetLabel(r.offset_minutes, t)}</bdi></td>
                    <td>{CHANNEL_LABELS[r.channel]?.[lang] ?? r.channel}</td>
                    <td className="b2b-mono">{r.message}</td>
                    <td>{r.tag ? <span className="ma-tag ma-tag--soft">{r.tag}</span> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </Card>
    </>
  );
}
