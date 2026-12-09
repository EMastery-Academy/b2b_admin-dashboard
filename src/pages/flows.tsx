import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, ErrorAlert, Field, Loading, PageHead } from "@/components/ui/kit";
import { Modal } from "@/components/ui/modal";
import { crm, crmKeys } from "@/lib/api/crm";
import { flowKeys, flowsApi } from "@/lib/api/flows";
import { useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { Seg } from "@/features/crm/ui";
import { CHANNEL_LABELS } from "@/features/crm/labels";
import { STATUS_BADGE } from "@/features/flows/model";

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

/** Custom flows (visual builder) and the built-in journeys (read-only, clonable). */
export default function FlowsPage() {
  const t = useT();
  const [tab, setTab] = useState<"custom" | "builtin">("custom");
  return (
    <>
      <PageHead
        title={t("الأتمتة", "Automations")}
        sub={t("تدفقات مخصصة تبنيها هنا، والرحلات المدمجة كما تعمل الآن.", "Custom flows you build here, and the built-in journeys as they run now.")}
      />
      <div className="b2b-toolbar">
        <Seg
          label={t("العرض", "View")}
          value={tab}
          onChange={setTab}
          options={[
            { value: "custom", label: t("تدفقات مخصصة", "Custom flows") },
            { value: "builtin", label: t("الرحلات المدمجة", "Built-in journeys") },
          ]}
        />
      </div>
      {tab === "custom" ? <CustomFlows /> : <BuiltIn />}
    </>
  );
}

function CustomFlows() {
  const t = useT();
  const navigate = useNavigate();
  const canEdit = useCan("flows.edit");
  const [archived, setArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const list = useQuery({ queryKey: flowKeys.list(archived), queryFn: () => flowsApi.list(archived) });
  return (
    <Card
      title={t("تدفقات مخصصة", "Custom flows")}
      flush
      actions={
        <>
          <Button sm kind="ghost" label={archived ? t("إخفاء المؤرشف", "Hide archived") : t("عرض المؤرشف", "Show archived")} onClick={() => setArchived(!archived)} />
          {canEdit ? <Button sm kind="primary" icon="plus" label={t("تدفق جديد", "New flow")} onClick={() => setCreating(true)} /> : null}
        </>
      }
    >
      {list.isLoading ? <Loading /> : <ErrorAlert error={list.error} />}
      {list.data && !list.data.length ? (
        <p className="b2b-muted" style={{ padding: "var(--space-4)" }}>
          {t("لا تدفقات بعد. ابدأ من الصفر أو انسخ رحلة مدمجة.", "No flows yet. Start blank or clone a built-in journey.")}
        </p>
      ) : null}
      {list.data?.length ? (
        <table className="ma-table">
          <thead>
            <tr>
              <th>{t("الاسم", "Name")}</th>
              <th>{t("الحالة", "Status")}</th>
              <th>{t("الإصدار", "Version")}</th>
              <th>{t("تشغيلات جارية", "Active runs")}</th>
              <th>{t("كل التشغيلات", "All runs")}</th>
              <th>{t("آخر تعديل", "Edited")}</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((f) => (
              <tr key={f.flow_id}>
                <td>
                  <Link to={`/flows/${f.flow_id}`}>{f.name}</Link>
                  {f.source_builtin ? <div className="b2b-muted">{t("منسوخ من", "cloned from")} <span className="b2b-mono">{f.source_builtin}</span></div> : null}
                </td>
                <td><Badge def={STATUS_BADGE[f.status]} /></td>
                <td className="ma-num">{f.published_version ?? "—"}</td>
                <td className="ma-num">{f.runs_active}</td>
                <td className="ma-num">{f.runs_total}</td>
                <td>{formatDateTime(f.updated_at)}{f.updated_by ? <div className="b2b-muted">{f.updated_by}</div> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {creating ? <NewFlowDialog onClose={() => setCreating(false)} onCreated={(id) => navigate(`/flows/${id}`)} /> : null}
    </Card>
  );
}

function NewFlowDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (flowId: string) => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const builtin = useQuery({ queryKey: flowKeys.builtin, queryFn: flowsApi.builtin, staleTime: 5 * 60_000 });
  const create = useMutation({
    mutationFn: () => flowsApi.create({ name: name.trim(), from_builtin: from || null }),
    onSuccess: (out) => onCreated(out.flow_id),
  });
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("تدفق جديد", "New flow")}
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
          <Button kind="primary" label={create.isPending ? t("جارٍ…", "Working…") : t("إنشاء", "Create")} disabled={!name.trim() || create.isPending} onClick={() => create.mutate()} />
        </>
      }
    >
      <ErrorAlert error={create.error} />
      <Field id="nf-name" label={t("الاسم", "Name")} value={name} maxLength={120} required onChange={setName} />
      <Field
        id="nf-from"
        label={t("ابدأ من", "Start from")}
        value={from}
        options={[["", t("تدفق فارغ", "A blank flow")], ...(builtin.data ?? []).map((b): [string, string] => [b.key, `${b.title} (${b.key})`])]}
        onChange={setFrom}
      />
      <p className="b2b-muted">{t("يبدأ كمسودة. لا شيء يعمل قبل النشر.", "It starts as a draft. Nothing runs until you publish.")}</p>
    </Modal>
  );
}

function BuiltIn() {
  const t = useT();
  const lang = useLang();
  const autos = useQuery({ queryKey: crmKeys.automations, queryFn: () => crm.automations() as Promise<AutomationsOut> });
  const matrix = useQuery({ queryKey: crmKeys.matrix, queryFn: () => crm.matrix() as Promise<MatrixOut> });
  const a = autos.data as AutomationsOut | undefined;
  const m = matrix.data as MatrixOut | undefined;

  return (
    <>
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
                  <p style={{ marginBlock: "0 var(--space-2)" }}>
                    <Link to={`/flows/builtin/${auto.key}`}>{t("عرض كتدفق ونسخه", "View as a flow / clone")}</Link>
                  </p>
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
