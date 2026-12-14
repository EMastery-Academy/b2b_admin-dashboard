import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, Empty, ErrorAlert, Field, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { PasswordField } from "@/components/ui/password-field";
import { toast } from "@/components/ui/toast";
import { Seg } from "@/features/crm/ui";
import { team, teamKeys, type ApiKey, type AuditEntry, type TeamUser } from "@/lib/api/team";
import { useAuth, useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";

type L = { ar: string; en: string };

/** What each scope lets a person do, in plain words. Unknown scopes show as their raw name. */
const SCOPE_LABEL: Record<string, L> = {
  "sales:read": { ar: "عرض العملاء والصفقات والإحصاءات", en: "See leads, deals and stats" },
  "sales:write": { ar: "إدارة الرحلات والنماذج والحملات وصفحات الشركات", en: "Run journeys, forms, campaigns, company pages" },
  "marketing:read": { ar: "عرض جهات الاتصال والأتمتة", en: "See contacts and automations" },
  "marketing:write": { ar: "تعديل الأتمتة والبريد وصفحة الهبوط", en: "Edit automations, emails and the landing" },
  "messaging:read": { ar: "عرض الرسائل ومرسلي البريد", en: "See messaging and senders" },
  "messaging:write": { ar: "إدارة الرسائل وقوالب البريد", en: "Manage messaging and email templates" },
  "content:read": { ar: "عرض استوديو البريد", en: "See the email studio" },
  "content:write": { ar: "تعديل مسودات البريد وإرسال تجربة", en: "Edit email drafts, send tests" },
  "content:publish": { ar: "نشر البريد للعملاء", en: "Publish emails to customers" },
  "catalog:read": { ar: "عرض المكتبة", en: "See the library" },
  "catalog:write": { ar: "تعديل المكتبة", en: "Edit the library" },
  "integrations:read": { ar: "عرض التكاملات والإعدادات", en: "See integrations and settings" },
  "integrations:admin": { ar: "تعديل التكاملات والإعدادات", en: "Change integrations and settings" },
  "identity:admin": { ar: "إدارة الفريق ومفاتيح API", en: "Manage the team and API keys" },
  "audit:read": { ar: "عرض سجل التغييرات", en: "See the audit log" },
  "sales:intake": { ar: "استقبال العملاء من النماذج (للأنظمة فقط)", en: "Lead intake from forms (machines only)" },
  "ai:use": { ar: "ربط Claude وChatGPT بالعمليات", en: "Connect Claude and ChatGPT to operations" },
  "ai:full_access": { ar: "منح الذكاء الاصطناعي وصولًا كاملًا", en: "Give AI apps full access" },
  "ai:no_expiry": { ar: "اتصالات ذكاء اصطناعي بلا تاريخ انتهاء", en: "AI connections with no end date" },
  "crm:read": { ar: "عرض سجلات Bitrix (عملاء، صفقات، جهات اتصال)", en: "See Bitrix records (leads, deals, contacts)" },
  "crm:write": { ar: "إضافة ملاحظات ومهام في Bitrix", en: "Add notes and tasks in Bitrix" },
  "campaigns:send": { ar: "إرسال بريد جماعي لشريحة", en: "Send bulk email to a segment" },
  "flows:publish": { ar: "نشر الأتمتة على العملاء", en: "Publish automations to real leads" },
  "webhooks:read": { ar: "عرض الويب هوكس الواردة والصادرة", en: "See inbound and outbound webhooks" },
  "webhooks:manage": { ar: "إدارة الويب هوكس (إعادة، تدوير، اشتراكات)", en: "Manage webhooks (replay, rotate, subscriptions)" },
};

/** Machine-only scopes are offered for API keys, never for people. */
const MACHINE_ONLY = new Set(["sales:intake"]);

type Role = { id: string; label: L; hint: L; scopes: string[] };

const ROLES: Role[] = [
  { id: "admin", label: { ar: "مدير كامل", en: "Full admin" }, hint: { ar: "كل شيء، بما فيه الفريق", en: "Everything, including the team" }, scopes: ["*"] },
  {
    id: "marketing",
    label: { ar: "التسويق", en: "Marketing" },
    hint: { ar: "الأتمتة والبريد والحملات وصفحة الهبوط", en: "Automations, emails, campaigns, landing" },
    scopes: ["marketing:*", "messaging:*", "content:*", "sales:read", "catalog:read", "integrations:read"],
  },
  { id: "content", label: { ar: "فريق المحتوى", en: "Content team" }, hint: { ar: "نصوص البريد وتصميمه فقط", en: "Email copy and layout only" }, scopes: ["content:*"] },
  {
    id: "sales",
    label: { ar: "مدير مبيعات", en: "Sales manager" },
    hint: { ar: "العملاء والصفقات والرحلات والحملات", en: "Leads, deals, journeys, campaigns" },
    scopes: ["sales:*", "marketing:read", "messaging:read"],
  },
  { id: "viewer", label: { ar: "مشاهدة فقط", en: "View only" }, hint: { ar: "الإحصاءات والعملاء بدون تعديل", en: "Stats and leads, no changes" }, scopes: ["sales:read", "marketing:read"] },
];

function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

function roleOf(scopes: string[]): Role | undefined {
  return ROLES.find((r) => sameSet(r.scopes, scopes));
}

const STATUS_BADGE = {
  active: { label: { ar: "فعّال", en: "Active" }, tone: "success" },
  disabled: { label: { ar: "موقوف", en: "Disabled" }, tone: "neutral" },
} as const;

type Tab = "users" | "keys" | "audit";

/** Team accounts, access and machine keys on b2b_backend. */
export default function TeamPage() {
  const t = useT();
  const kind = useAuth((s) => s.kind);
  const canAudit = useCan("audit.view");
  const canManage = useCan("team.manage");
  const [tab, setTab] = useState<Tab>(canManage ? "users" : "audit");

  if (kind !== "b2b")
    return (
      <>
        <PageHead title={t("الفريق", "Team")} />
        <Alert kind="info" title={t("حسابات الفريق تُدار في لوحة B2C حتى التحويل", "Team accounts are managed in the B2C admin until cutover")}>
          {t(
            "على الخادم الحالي يدخل الفريق بحسابات مشرفي B2C بصلاحية التسويق. بعد التحويل إلى b2b_backend تُدار الحسابات والصلاحيات هنا.",
            "On the current backend the team signs in with B2C admin accounts that have marketing access. After the switch to b2b_backend, accounts and access are managed here.",
          )}
        </Alert>
      </>
    );

  const tabs: { value: Tab; label: string }[] = [
    ...(canManage ? [{ value: "users" as Tab, label: t("الأعضاء", "People") }, { value: "keys" as Tab, label: t("مفاتيح API", "API keys") }] : []),
    ...(canAudit ? [{ value: "audit" as Tab, label: t("سجل التغييرات", "Audit log") }] : []),
  ];
  return (
    <>
      <PageHead
        title={t("الفريق", "Team")}
        sub={t("من يدخل اللوحة وماذا يستطيع أن يفعل، ومفاتيح الأنظمة الخارجية.", "Who signs in to the dashboard and what they can do, plus keys for outside systems.")}
        actions={<Seg value={tab} options={tabs} onChange={setTab} label={t("القسم", "Section")} />}
      />
      {tab === "users" && canManage ? <UsersTab /> : null}
      {tab === "keys" && canManage ? <KeysTab /> : null}
      {tab === "audit" && canAudit ? <AuditTab /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------------------- people

function UsersTab() {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const me = useAuth((s) => s.admin?.admin_user_id);
  const users = useQuery({ queryKey: teamKeys.users, queryFn: team.users });
  const [editing, setEditing] = useState<TeamUser | "new" | null>(null);
  const [toggling, setToggling] = useState<TeamUser | null>(null);

  const toggle = useMutation({
    mutationFn: (u: TeamUser) => team.updateUser(u.admin_user_id, { status: u.status === "active" ? "disabled" : "active" }),
    onSuccess: () => {
      setToggling(null);
      void client.invalidateQueries({ queryKey: teamKeys.users });
    },
  });

  const rows = users.data ?? [];
  return (
    <>
      <Card
        flush
        title={t("الأعضاء", "People")}
        actions={<Button kind="primary" sm icon="plus" label={t("إضافة عضو", "Add person")} onClick={() => setEditing("new")} />}
      >
        {users.isLoading ? <Loading /> : <ErrorAlert error={users.error} />}
        {users.data && !rows.length ? <Empty text={t("لا يوجد أعضاء.", "No one yet.")} /> : null}
        {rows.length ? (
          <table className="ma-table">
            <thead>
              <tr>
                <th>{t("الاسم", "Name")}</th><th>{t("البريد", "Email")}</th><th>{t("الصلاحية", "Access")}</th><th>{t("الحالة", "State")}</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => {
                const role = roleOf(u.scopes);
                return (
                  <tr key={u.admin_user_id}>
                    <td>{u.full_name ?? "—"}{u.admin_user_id === me ? <span className="tm-you">{t("أنت", "you")}</span> : null}</td>
                    <td className="b2b-mono" dir="ltr">{u.email}</td>
                    <td title={u.scopes.join(", ")}>{role ? role.label[lang] : t(`مخصصة (${u.scopes.length})`, `Custom (${u.scopes.length})`)}</td>
                    <td><Badge def={STATUS_BADGE[u.status as keyof typeof STATUS_BADGE] ?? { label: { ar: u.status, en: u.status }, tone: "neutral" }} /></td>
                    <td className="tm-actions">
                      <Button kind="ghost" sm icon="edit" label={t("تعديل", "Edit")} onClick={() => setEditing(u)} />
                      {u.admin_user_id !== me ? (
                        <Button kind="ghost" sm icon={u.status === "active" ? "x" : "check"} label={u.status === "active" ? t("إيقاف", "Disable") : t("تفعيل", "Enable")} onClick={() => setToggling(u)} />
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
      </Card>

      {editing ? <UserModal user={editing === "new" ? null : editing} isSelf={editing !== "new" && editing.admin_user_id === me} onClose={() => setEditing(null)} /> : null}

      <ConfirmModal
        open={Boolean(toggling)}
        onOpenChange={(open) => !open && setToggling(null)}
        tone={toggling?.status === "active" ? "danger" : undefined}
        title={toggling?.status === "active" ? t("إيقاف الحساب؟", "Disable this account?") : t("تفعيل الحساب؟", "Enable this account?")}
        message={
          toggling?.status === "active"
            ? t(`لن يستطيع ${toggling?.email} الدخول، وتنتهي جلساته الحالية عند التحديث التالي.`, `${toggling?.email} can no longer sign in; open sessions end at their next refresh.`)
            : t(`سيستطيع ${toggling?.email} الدخول مرة أخرى.`, `${toggling?.email} can sign in again.`)
        }
        confirmLabel={toggling?.status === "active" ? t("إيقاف", "Disable") : t("تفعيل", "Enable")}
        loading={toggle.isPending}
        onConfirm={() => toggling && toggle.mutate(toggling)}
      />
      <ErrorAlert error={toggle.error} />
    </>
  );
}

function ScopePicker({ value, onChange, machine = false }: { value: string[]; onChange: (scopes: string[]) => void; machine?: boolean }) {
  const t = useT();
  const lang = useLang();
  const known = useQuery({ queryKey: teamKeys.scopes, queryFn: team.scopes, staleTime: 5 * 60_000 });
  const role = roleOf(value);
  const [custom, setCustom] = useState(!machine && !role && value.length > 0);
  const offered = useMemo(
    () => (known.data ?? Object.keys(SCOPE_LABEL)).filter((s) => (machine ? true : !MACHINE_ONLY.has(s))),
    [known.data, machine],
  );
  // A wildcard grant shows as every scope of its area ticked; editing it expands to exact scopes.
  const expanded = value.includes("*") ? offered : offered.filter((s) => value.includes(s) || value.includes(`${s.split(":")[0]}:*`));

  return (
    <div className="tm-scopes">
      {!machine ? (
        <div className="tm-roles" role="radiogroup" aria-label={t("الدور", "Role")}>
          {ROLES.map((r) => (
            <label key={r.id} className="tm-role" data-on={!custom && role?.id === r.id ? "" : undefined}>
              <input type="radio" name="role" checked={!custom && role?.id === r.id} onChange={() => { setCustom(false); onChange(r.scopes); }} />
              <span><strong>{r.label[lang]}</strong><small>{r.hint[lang]}</small></span>
            </label>
          ))}
          <label className="tm-role" data-on={custom ? "" : undefined}>
            <input type="radio" name="role" checked={custom} onChange={() => { setCustom(true); onChange(expanded); }} />
            <span><strong>{t("مخصصة", "Custom")}</strong><small>{t("اختر الصلاحيات بنفسك", "Pick each permission")}</small></span>
          </label>
        </div>
      ) : null}
      {machine || custom ? (
        <div className="tm-grid">
          {offered.map((s) => (
            <label key={s} className="tm-check">
              <input
                type="checkbox"
                checked={expanded.includes(s)}
                onChange={(e) => onChange(e.target.checked ? [...expanded, s] : expanded.filter((x) => x !== s))}
              />
              <span>{SCOPE_LABEL[s]?.[lang] ?? s}<small className="b2b-mono" dir="ltr">{s}</small></span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function UserModal({ user, isSelf, onClose }: { user: TeamUser | null; isSelf: boolean; onClose: () => void }) {
  const t = useT();
  const client = useQueryClient();
  const [email, setEmail] = useState(user?.email ?? "");
  const [name, setName] = useState(user?.full_name ?? "");
  const [password, setPassword] = useState("");
  const [scopes, setScopes] = useState<string[]>(user?.scopes ?? ROLES[1].scopes);
  const losesTeam = isSelf && !scopes.includes("*") && !scopes.includes("identity:admin") && !scopes.includes("identity:*");

  const save = useMutation({
    mutationFn: () =>
      user
        ? team.updateUser(user.admin_user_id, { full_name: name.trim() || null, scopes, ...(password ? { password } : {}) })
        : team.createUser({ email: email.trim(), full_name: name.trim() || null, password, scopes }),
    onSuccess: () => {
      toast.success(user ? t("حُفظت التغييرات", "Saved") : t("أُضيف العضو", "Person added"), user ? undefined : t("أرسل له كلمة المرور بطريقة آمنة.", "Share the password with them securely."));
      void client.invalidateQueries({ queryKey: teamKeys.users });
      void client.invalidateQueries({ queryKey: teamKeys.audit });
      onClose();
    },
  });
  const valid = scopes.length > 0 && !losesTeam && (user ? !password || password.length >= 12 : email.includes("@") && password.length >= 12);

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={user ? t(`تعديل ${user.email}`, `Edit ${user.email}`) : t("إضافة عضو", "Add a person")}
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
          <Button kind="primary" label={user ? t("حفظ", "Save") : t("إضافة", "Add")} disabled={!valid || save.isPending} onClick={() => save.mutate()} />
        </>
      }
    >
      <div className="es-row es-row--2">
        {!user ? <Field id="tm-email" label={t("البريد", "Email")} type="email" value={email} onChange={setEmail} required dir="ltr" autoComplete="off" /> : null}
        <Field id="tm-name" label={t("الاسم", "Name")} value={name} onChange={setName} />
        <PasswordField
          id="tm-password"
          label={user ? t("كلمة مرور جديدة (اختياري)", "New password (optional)") : t("كلمة المرور", "Password")}
          value={password}
          onChange={setPassword}
          required={!user}
          hint={t("12 حرفًا على الأقل.", "At least 12 characters.")}
        />
      </div>
      <h4 className="tm-h">{t("الصلاحية", "Access")}</h4>
      <ScopePicker value={scopes} onChange={setScopes} />
      {losesTeam ? <Alert kind="warning" title={t("لا يمكنك إزالة صلاحية إدارة الفريق عن نفسك.", "You can't remove your own team admin access.")} /> : null}
      <ErrorAlert error={save.error} />
    </Modal>
  );
}

// ---------------------------------------------------------------------------------------- API keys

function KeysTab() {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const keys = useQuery({ queryKey: teamKeys.apiKeys, queryFn: team.apiKeys });
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["sales:intake"]);
  const [shown, setShown] = useState<{ name: string; key: string } | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);

  const refresh = () => {
    void client.invalidateQueries({ queryKey: teamKeys.apiKeys });
    void client.invalidateQueries({ queryKey: teamKeys.audit });
  };
  const create = useMutation({
    mutationFn: () => team.createApiKey({ name: name.trim(), scopes }),
    onSuccess: (out) => {
      setCreating(false);
      setShown({ name: out.name, key: out.key });
      setName("");
      setScopes(["sales:intake"]);
      refresh();
    },
  });
  const revoke = useMutation({
    mutationFn: (id: string) => team.revokeApiKey(id),
    onSuccess: () => {
      setRevoking(null);
      refresh();
    },
  });

  const rows = keys.data ?? [];
  return (
    <>
      <Card
        flush
        title={t("مفاتيح API", "API keys")}
        actions={<Button kind="primary" sm icon="plus" label={t("مفتاح جديد", "New key")} onClick={() => setCreating(true)} />}
      >
        <p className="tm-note">{t("للأنظمة الخارجية فقط (مثل نماذج الموقع). يظهر المفتاح مرة واحدة عند إنشائه.", "For outside systems only (such as the site's forms). A key is shown once, when it is created.")}</p>
        {keys.isLoading ? <Loading /> : <ErrorAlert error={keys.error} />}
        {keys.data && !rows.length ? <Empty text={t("لا توجد مفاتيح.", "No keys yet.")} /> : null}
        {rows.length ? (
          <table className="ma-table">
            <thead>
              <tr>
                <th>{t("الاسم", "Name")}</th><th>{t("البادئة", "Prefix")}</th><th>{t("الصلاحيات", "Scopes")}</th>
                <th>{t("آخر استخدام", "Last used")}</th><th>{t("الحالة", "State")}</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((k) => (
                <tr key={k.api_key_id}>
                  <td>{k.name}</td>
                  <td className="b2b-mono" dir="ltr">{k.prefix}…</td>
                  <td>{k.scopes.map((s) => SCOPE_LABEL[s]?.[lang] ?? s).join("، ")}</td>
                  <td>{k.last_used_at ? formatDateTime(k.last_used_at) : "—"}</td>
                  <td>{k.revoked_at ? <Badge def={{ label: { ar: "ملغى", en: "Revoked" }, tone: "neutral" }} /> : <Badge def={{ label: { ar: "فعّال", en: "Active" }, tone: "success" }} />}</td>
                  <td>{!k.revoked_at ? <Button kind="ghost" sm icon="x" label={t("إلغاء", "Revoke")} onClick={() => setRevoking(k)} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>

      {creating ? (
        <Modal
          open
          onOpenChange={(open) => !open && setCreating(false)}
          size="lg"
          title={t("مفتاح API جديد", "New API key")}
          footer={
            <>
              <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={() => setCreating(false)} />
              <Button kind="primary" label={t("إنشاء", "Create")} disabled={!name.trim() || !scopes.length || create.isPending} onClick={() => create.mutate()} />
            </>
          }
        >
          <Field id="key-name" label={t("الاسم", "Name")} value={name} onChange={setName} required hint={t("مثل: نماذج موقع الشركات", "For example: business site forms")} />
          <h4 className="tm-h">{t("الصلاحيات", "Scopes")}</h4>
          <ScopePicker value={scopes} onChange={setScopes} machine />
          <ErrorAlert error={create.error} />
        </Modal>
      ) : null}

      {shown ? (
        <Modal
          open
          onOpenChange={(open) => !open && setShown(null)}
          title={t(`المفتاح «${shown.name}»`, `Key “${shown.name}”`)}
          footer={<Button kind="primary" label={t("حفظته", "I saved it")} onClick={() => setShown(null)} />}
        >
          <Alert kind="warning" title={t("انسخ المفتاح الآن: لن يظهر مرة أخرى.", "Copy the key now: it won't be shown again.")} />
          <div className="tm-secret">
            <code dir="ltr">{shown.key}</code>
            <Button
              kind="soft"
              sm
              icon="copy"
              label={t("نسخ", "Copy")}
              onClick={() => void navigator.clipboard.writeText(shown.key).then(() => toast.success(t("نُسخ", "Copied")))}
            />
          </div>
        </Modal>
      ) : null}

      <ConfirmModal
        open={Boolean(revoking)}
        onOpenChange={(open) => !open && setRevoking(null)}
        tone="danger"
        title={t("إلغاء المفتاح؟", "Revoke this key?")}
        message={t(`كل نظام يستخدم «${revoking?.name}» يتوقف فورًا.`, `Every system using “${revoking?.name}” stops working at once.`)}
        confirmLabel={t("إلغاء المفتاح", "Revoke")}
        loading={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.api_key_id)}
      />
    </>
  );
}

// ---------------------------------------------------------------------------------------- audit

const ACTION_LABEL: Record<string, L> = {
  "identity.user.create": { ar: "إضافة عضو", en: "Person added" },
  "identity.user.update": { ar: "تعديل عضو", en: "Person changed" },
  "identity.api_key.create": { ar: "إنشاء مفتاح", en: "Key created" },
  "identity.api_key.revoke": { ar: "إلغاء مفتاح", en: "Key revoked" },
};

function changes(entry: AuditEntry): string {
  if (!entry.after_json) return "";
  try {
    const after = JSON.parse(entry.after_json) as Record<string, unknown>;
    return Object.entries(after)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
      .join(" · ");
  } catch {
    return entry.after_json;
  }
}

function AuditTab() {
  const t = useT();
  const lang = useLang();
  const canManage = useCan("team.manage");
  const audit = useQuery({ queryKey: teamKeys.audit, queryFn: () => team.audit() });
  const users = useQuery({ queryKey: teamKeys.users, queryFn: team.users, enabled: canManage });
  const who = new Map((users.data ?? []).map((u) => [u.admin_user_id, u.email]));
  const rows = audit.data ?? [];
  return (
    <Card flush title={t("سجل التغييرات", "Audit log")}>
      {audit.isLoading ? <Loading /> : <ErrorAlert error={audit.error} />}
      {audit.data && !rows.length ? <Empty text={t("لا توجد تغييرات مسجلة.", "Nothing recorded yet.")} /> : null}
      {rows.length ? (
        <table className="ma-table">
          <thead>
            <tr><th>{t("الوقت", "When")}</th><th>{t("من", "Who")}</th><th>{t("ماذا", "What")}</th><th>{t("التفاصيل", "Details")}</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.audit_id}>
                <td>{formatDateTime(r.occurred_at)}</td>
                <td dir="ltr" className="b2b-mono">{r.actor_id ? (who.get(r.actor_id) ?? r.actor_kind) : r.actor_kind}</td>
                <td>{ACTION_LABEL[r.action]?.[lang] ?? r.action}</td>
                <td className="tm-detail">{changes(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </Card>
  );
}
