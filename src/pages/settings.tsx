import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, ErrorAlert, IconButton, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { settings, settingsKeys, type SettingEntry, type SettingGroup } from "@/lib/api/settings";
import { useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { Seg } from "@/features/crm/ui";

/** Only the B2B sales groups; the B2C backend's other groups stay in the B2C admin. */
const B2B_GROUP = (id: string) => id.startsWith("crm.");

const SOURCE_BADGE = {
  admin: { label: { ar: "من اللوحة", en: "Dashboard" }, tone: "info" },
  env: { label: { ar: "من البيئة", en: "Environment" }, tone: "neutral" },
  default: { label: { ar: "افتراضي", en: "Default" }, tone: "neutral" },
} as const;

/** Runtime switches: non-secret B2B settings, applied without a redeploy. Secrets stay in the environment. */
export default function SettingsPage() {
  const t = useT();
  const overview = useQuery({ queryKey: settingsKeys.overview, queryFn: settings.overview, refetchOnWindowFocus: false });
  const groups = (overview.data?.groups ?? []).filter((g) => B2B_GROUP(g.id));
  const off = overview.error instanceof ApiError && overview.error.status === 404;
  return (
    <>
      <PageHead
        title={t("مفاتيح التشغيل", "Runtime switches")}
        sub={t("إعدادات مبيعات الشركات التي تتغير بدون إعادة نشر. الأسرار (المفاتيح والرموز) تبقى في البيئة.", "B2B sales settings that change without a redeploy. Secrets (keys, tokens) stay in the environment.")}
      />
      {overview.isLoading ? <Loading /> : off ? (
        <Alert kind="info" title={t("الإعدادات من اللوحة متوقفة على هذا الخادم", "Dashboard settings are turned off on this backend")}>
          {t("القيم تأتي من متغيرات البيئة فقط (SETTINGS_RUNTIME_ENABLED).", "Values come from environment variables only (SETTINGS_RUNTIME_ENABLED).")}
        </Alert>
      ) : <ErrorAlert error={overview.error} />}
      {overview.data && !overview.data.store.enabled ? (
        <Alert kind="warning" title={t("مخزن الإعدادات غير متاح: القيم من البيئة فقط", "Settings store unavailable: values come from the environment only")}>
          {overview.data.store.error ?? overview.data.store.db}
        </Alert>
      ) : null}
      {groups.map((g) => <GroupCard key={g.id} group={g} />)}
      {overview.data && !groups.length ? <Alert kind="info" title={t("لا توجد إعدادات قابلة للتعديل.", "No editable settings.")} /> : null}
    </>
  );
}

function shown(entry: SettingEntry): string {
  const v = entry.value;
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function GroupCard({ group }: { group: SettingGroup }) {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const canEdit = useCan("settings.edit");
  const [edits, setEdits] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [revert, setRevert] = useState<SettingEntry | null>(null);
  const changed = Object.keys(edits);

  const refresh = () => client.invalidateQueries({ queryKey: settingsKeys.overview });
  const save = useMutation({
    mutationFn: () => settings.update(edits),
    onSuccess: (out) => {
      toast.success(t("حُفظت الإعدادات", "Settings saved"), out.restart_required.length ? t(`تحتاج إعادة تشغيل: ${out.restart_required.join(", ")}`, `Restart needed: ${out.restart_required.join(", ")}`) : t("تُطبّق الآن.", "Applied now."));
      setEdits({});
      setErrors({});
      void refresh();
    },
    onError: (error) => {
      const d = error instanceof ApiError ? (error.details.detail as { errors?: Record<string, string> } | undefined) : undefined;
      if (d?.errors) setErrors(d.errors);
    },
  });
  const drop = useMutation({
    mutationFn: (key: string) => settings.revert(key),
    onSuccess: () => {
      setRevert(null);
      void refresh();
    },
  });

  const entries = group.entries.filter((e) => !e.deprecated);
  return (
    <Card
      className="b2b-section"
      title={group.label[lang] ?? group.id}
      actions={
        canEdit && changed.length ? (
          <div className="b2b-toolbar" style={{ margin: 0 }}>
            <Button kind="ghost" sm label={t("تجاهل", "Discard")} onClick={() => { setEdits({}); setErrors({}); }} />
            <Button kind="primary" sm icon="check" label={t(`حفظ ${changed.length}`, `Save ${changed.length}`)} disabled={save.isPending} onClick={() => save.mutate()} />
          </div>
        ) : null
      }
    >
      <p className="b2b-muted" style={{ marginTop: 0 }}>{group.description[lang]}</p>
      <ErrorAlert error={save.error && !(save.error instanceof ApiError && save.error.status === 422) ? save.error : drop.error} />
      <div className="st-list">
        {entries.map((e) => (
          <div key={e.key} className="st-row" data-changed={e.key in edits || undefined}>
            <div className="st-meta">
              <label className="ma-label" htmlFor={`s-${e.key}`}>{e.label}</label>
              <span className="b2b-mono b2b-muted">{e.key}</span>
              {e.hint ? <span className="ma-help">{e.hint}</span> : null}
              {errors[e.key] || e.invalid_reason ? <span className="st-error" role="alert">{errors[e.key] ?? e.invalid_reason}</span> : null}
            </div>
            <div className="st-control">
              {e.secret ? (
                <Badge def={e.is_set ? { label: { ar: "سرّ مضبوط في البيئة", en: "Secret set in env" }, tone: "success" } : { label: { ar: "سرّ غير مضبوط", en: "Secret not set" }, tone: "warning" }} />
              ) : (
                <Control entry={e} value={e.key in edits ? edits[e.key] : undefined} disabled={!canEdit} onChange={(v) => setEdits((x) => ({ ...x, [e.key]: v }))} />
              )}
              <div className="st-source">
                <Badge def={SOURCE_BADGE[e.source] ?? SOURCE_BADGE.default} />
                {e.applies === "restart" || e.worker_restart ? <span className="es-chip">{t("بعد إعادة التشغيل", "after restart")}</span> : null}
                {e.updated_at && e.source === "admin" ? <span className="b2b-muted">{formatDateTime(e.updated_at)} · {e.updated_by_email ?? ""}</span> : null}
                {canEdit && e.source === "admin" && !e.secret ? <IconButton icon="history" label={t("العودة لقيمة البيئة", "Revert to the environment value")} onClick={() => setRevert(e)} /> : null}
              </div>
            </div>
          </div>
        ))}
      </div>
      <ConfirmModal
        open={Boolean(revert)}
        onOpenChange={(o) => !o && setRevert(null)}
        tone="warning"
        title={t("العودة لقيمة البيئة؟", "Revert to the environment value?")}
        message={t(`يُحذف التعديل على ${revert?.key ?? ""} وتعود قيمة البيئة أو الافتراضية.`, `Drops the override of ${revert?.key ?? ""}; the environment or default value applies again.`)}
        confirmLabel={t("عودة", "Revert")}
        loading={drop.isPending}
        onConfirm={() => revert && drop.mutate(revert.key)}
      />
    </Card>
  );
}

function Control({ entry, value, disabled, onChange }: { entry: SettingEntry; value: unknown; disabled: boolean; onChange: (v: unknown) => void }) {
  const t = useT();
  const id = `s-${entry.key}`;
  if (entry.kind === "bool") {
    const current = value === undefined ? Boolean(entry.value) : Boolean(value);
    return (
      <Seg
        value={current ? "on" : "off"}
        onChange={(v) => !disabled && onChange(v === "on")}
        label={entry.label}
        options={[{ value: "on", label: t("مفعّل", "On") }, { value: "off", label: t("متوقف", "Off") }]}
      />
    );
  }
  if (entry.kind === "enum" && entry.choices.length) {
    return (
      <select id={id} className="ma-select es-input" disabled={disabled} value={String(value ?? entry.value ?? "")} onChange={(e) => onChange(e.target.value)}>
        {entry.choices.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    );
  }
  const text = value === undefined ? shown(entry) : String(value);
  const long = text.length > 60 || text.startsWith("{") || text.startsWith("[");
  const numeric = entry.kind === "int" || entry.kind === "float" || entry.kind === "decimal";
  const ltr = entry.kind !== "string" || long;
  return long ? (
    <textarea id={id} className="ma-input es-input es-textarea" dir="ltr" rows={Math.min(8, Math.max(3, Math.ceil(text.length / 70)))} disabled={disabled} value={text} onChange={(e) => onChange(e.target.value)} />
  ) : (
    <input
      id={id}
      className="ma-input es-input"
      dir={ltr ? "ltr" : "auto"}
      type={numeric ? "number" : "text"}
      step={entry.kind === "int" ? 1 : "any"}
      disabled={disabled}
      value={text}
      placeholder={entry.default !== null && entry.default !== undefined ? String(entry.default) : undefined}
      onChange={(e) => onChange(numeric && e.target.value !== "" ? Number(e.target.value) : e.target.value)}
    />
  );
}
