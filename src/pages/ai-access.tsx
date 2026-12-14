import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, Empty, ErrorAlert, Field, Loading, PageHead, type BadgeDef } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { ai, aiKeys, type AiGrant, type AiToken } from "@/lib/api/ai";
import { useAuth } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";

const FULL_BADGE: BadgeDef = { label: { ar: "وصول كامل", en: "Full access" }, tone: "warning" };
const NEVER_BADGE: BadgeDef = { label: { ar: "بلا انتهاء", en: "No end date" }, tone: "info" };
const STATUS_BADGE: Record<string, BadgeDef> = {
  active: { label: { ar: "فعّال", en: "Active" }, tone: "success" },
  expired: { label: { ar: "منتهٍ", en: "Expired" }, tone: "neutral" },
  revoked: { label: { ar: "مُلغى", en: "Revoked" }, tone: "neutral" },
};

const CAPABILITY_TEXT: Record<string, { ar: string; en: string }> = {
  publish: { ar: "نشر الأتمتة والبريد وإيقافها", en: "Publish or pause automations and emails" },
  destructive: { ar: "إلغاء التشغيلات وإزالة الوسوم وتغييرات يصعب التراجع عنها", en: "Cancel runs, remove tags, hard-to-undo changes" },
  finance: { ar: "إرسال جماعي لشريحة من العملاء", en: "Bulk sends to a segment" },
};

function copy(text: string, done: string) {
  void navigator.clipboard?.writeText(text).then(() => toast.success(done));
}

/** AI access: connect Claude / ChatGPT to B2B operations, see connected apps, manage personal tokens. */
export default function AiAccessPage() {
  const t = useT();
  const kind = useAuth((s) => s.kind);
  const connection = useQuery({ queryKey: aiKeys.connection, queryFn: ai.connection, enabled: kind === "b2b" });

  if (kind !== "b2b")
    return (
      <>
        <PageHead title={t("وصول الذكاء الاصطناعي", "AI access")} />
        <Alert kind="info" title={t("متاح على خادم B2B فقط", "Available on the B2B backend only")}>
          {t("ربط Claude وChatGPT بعمليات B2B يعمل على b2b_backend.", "Connecting Claude and ChatGPT to B2B operations runs on b2b_backend.")}
        </Alert>
      </>
    );

  return (
    <>
      <PageHead
        title={t("وصول الذكاء الاصطناعي", "AI access")}
        sub={t(
          "اربط Claude أو ChatGPT بعمليات المبيعات والتسويق. يعمل التطبيق باسمك وضمن صلاحياتك فقط، وكل إرسال أو نشر يمر بخطوتي تجربة ثم تأكيد.",
          "Connect Claude or ChatGPT to sales and marketing operations. The app acts as you, within your permissions only, and every send or publish takes a dry run, then a confirmation.",
        )}
      />
      {connection.isLoading ? <Loading /> : <ErrorAlert error={connection.error} />}
      {connection.data ? (
        <>
          <ConnectorCard url={connection.data.connector_url} oauth={connection.data.oauth_enabled} />
          <ConnectedApps />
          <Tokens
            offered={connection.data.offered_scopes}
            capabilities={connection.data.capabilities}
            canFull={connection.data.can_full_access}
            canNever={connection.data.can_never_expire}
          />
        </>
      ) : null}
    </>
  );
}

function ConnectorCard({ url, oauth }: { url: string; oauth: boolean }) {
  const t = useT();
  const config = JSON.stringify({ mcpServers: { "mastery-b2b": { type: "http", url, headers: { Authorization: "Bearer ${MASTERY_B2B_TOKEN}" } } } }, null, 2);
  return (
    <Card title={t("الاتصال", "Connect")}>
      <div className="ai-conn">
        <div className="ai-conn__row">
          <span>{t("عنوان الموصّل (MCP)", "Connector URL (MCP)")}</span>
          <code className="b2b-mono" dir="ltr">{url}</code>
          <Button kind="ghost" sm icon="copy" label={t("نسخ", "Copy")} onClick={() => copy(url, t("نُسخ العنوان", "URL copied"))} />
        </div>
        {oauth ? (
          <ol className="ai-steps">
            <li>{t("Claude: الإعدادات ← الموصّلات ← إضافة موصّل مخصص، والصق العنوان.", "Claude: Settings → Connectors → Add custom connector, paste the URL.")}</li>
            <li>{t("ChatGPT: الإعدادات ← التطبيقات والموصّلات ← إنشاء (الوضع المطوّر)، والصق العنوان واختر OAuth.", "ChatGPT: Settings → Apps & Connectors → Create (developer mode), paste the URL and pick OAuth.")}</li>
            <li>{t("تفتح صفحة موافقة هنا: اختر الصلاحيات، أو «وصول كامل» و«بلا تاريخ انتهاء» إن كنت تملكهما.", "A consent page opens here: pick the permissions, or “Full access” and “No end date” if you hold them.")}</li>
          </ol>
        ) : (
          <Alert kind="warning" title={t("الربط بدون رمز (OAuth) متوقف على هذا الخادم", "Connecting without a token (OAuth) is off on this server")} />
        )}
        <details className="ai-details">
          <summary>{t("Claude Code وCursor وVS Code (برمز شخصي)", "Claude Code, Cursor, VS Code (personal token)")}</summary>
          <pre className="b2b-mono" dir="ltr">{`claude mcp add --transport http mastery-b2b ${url} --header "Authorization: Bearer $MASTERY_B2B_TOKEN"`}</pre>
          <pre className="b2b-mono" dir="ltr">{config}</pre>
        </details>
      </div>
    </Card>
  );
}

function ConnectedApps() {
  const t = useT();
  const client = useQueryClient();
  const grants = useQuery({ queryKey: aiKeys.grants, queryFn: ai.grants });
  const [revoking, setRevoking] = useState<AiGrant | null>(null);
  const revoke = useMutation({
    mutationFn: (id: string) => ai.revokeGrant(id),
    onSuccess: () => {
      setRevoking(null);
      toast.success(t("فُصل التطبيق", "App disconnected"));
      void client.invalidateQueries({ queryKey: aiKeys.grants });
    },
  });
  const rows = (grants.data ?? []).filter((g) => !g.revoked_at);
  return (
    <Card flush title={t("التطبيقات المرتبطة", "Connected apps")}>
      {grants.isLoading ? <Loading /> : <ErrorAlert error={grants.error} />}
      {grants.data && !rows.length ? <Empty icon="link" text={t("لا توجد تطبيقات مرتبطة بعد.", "No connected apps yet.")} /> : null}
      {rows.length ? (
        <table className="ma-table">
          <thead>
            <tr>
              <th>{t("التطبيق", "App")}</th><th>{t("الوصول", "Access")}</th><th>{t("المدة", "Term")}</th><th>{t("آخر استخدام", "Last used")}</th><th />
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.grant_id}>
                <td>{g.client_name ?? g.client_id}<small className="ai-sub">{t("رُبط", "Connected")} {formatDateTime(g.created_at)}</small></td>
                <td>{g.full_access ? <Badge def={FULL_BADGE} /> : <span title={g.scopes.join(", ")}>{t(`${g.scopes.length} صلاحية`, `${g.scopes.length} scopes`)}</span>}</td>
                <td>{g.never_expires ? <Badge def={NEVER_BADGE} /> : t("يتجدد حتى 30 يومًا من عدم الاستخدام", "Renews; ends after 30 idle days")}</td>
                <td>{g.last_used_at ? formatDateTime(g.last_used_at) : "—"}</td>
                <td className="tm-actions"><Button kind="ghost" sm icon="x" label={t("فصل", "Disconnect")} onClick={() => setRevoking(g)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <ConfirmModal
        open={Boolean(revoking)}
        onOpenChange={(open) => !open && setRevoking(null)}
        tone="danger"
        title={t("فصل التطبيق؟", "Disconnect this app?")}
        message={t(`يتوقف ${revoking?.client_name ?? ""} فورًا، ويحتاج للربط من جديد.`, `${revoking?.client_name ?? ""} stops working at once and must connect again.`)}
        confirmLabel={t("فصل", "Disconnect")}
        loading={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.grant_id)}
      />
      <ErrorAlert error={revoke.error} />
    </Card>
  );
}

function Tokens({ offered, capabilities, canFull, canNever }: { offered: string[]; capabilities: string[]; canFull: boolean; canNever: boolean }) {
  const t = useT();
  const client = useQueryClient();
  const tokens = useQuery({ queryKey: aiKeys.tokens, queryFn: ai.tokens });
  const [creating, setCreating] = useState(false);
  const [shown, setShown] = useState<{ name: string; secret: string } | null>(null);
  const [revoking, setRevoking] = useState<AiToken | null>(null);
  const revoke = useMutation({
    mutationFn: (id: string) => ai.revokeToken(id),
    onSuccess: () => {
      setRevoking(null);
      void client.invalidateQueries({ queryKey: aiKeys.tokens });
    },
  });
  const rows = tokens.data ?? [];
  return (
    <Card
      flush
      title={t("رموزك الشخصية", "Your personal tokens")}
      actions={<Button kind="primary" sm icon="plus" label={t("رمز جديد", "New token")} onClick={() => setCreating(true)} />}
    >
      {tokens.isLoading ? <Loading /> : <ErrorAlert error={tokens.error} />}
      {tokens.data && !rows.length ? <Empty icon="key" text={t("للأدوات التي لا تدعم الربط بالموافقة (Claude Code، Cursor).", "For tools without consent sign-in (Claude Code, Cursor).")} /> : null}
      {rows.length ? (
        <table className="ma-table">
          <thead>
            <tr>
              <th>{t("الاسم", "Name")}</th><th>{t("الوصول", "Access")}</th><th>{t("ينتهي", "Expires")}</th><th>{t("آخر استخدام", "Last used")}</th><th>{t("الحالة", "State")}</th><th />
            </tr>
          </thead>
          <tbody>
            {rows.map((tok) => (
              <tr key={tok.token_id}>
                <td>{tok.name}<small className="ai-sub b2b-mono" dir="ltr">{tok.token_prefix}…</small></td>
                <td>{tok.full_access ? <Badge def={FULL_BADGE} /> : <span title={tok.scopes.join(", ")}>{t(`${tok.scopes.length} صلاحية`, `${tok.scopes.length} scopes`)}</span>}</td>
                <td>{tok.never_expires ? <Badge def={NEVER_BADGE} /> : tok.expires_at ? formatDateTime(tok.expires_at) : "—"}</td>
                <td>{tok.last_used_at ? formatDateTime(tok.last_used_at) : "—"}<small className="ai-sub">{tok.last_client ?? ""}</small></td>
                <td><Badge def={STATUS_BADGE[tok.status] ?? STATUS_BADGE.revoked} /></td>
                <td className="tm-actions">
                  {tok.status === "active" ? <Button kind="ghost" sm icon="x" label={t("إلغاء", "Revoke")} onClick={() => setRevoking(tok)} /> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {creating ? (
        <TokenModal
          offered={offered}
          capabilities={capabilities}
          canFull={canFull}
          canNever={canNever}
          onClose={() => setCreating(false)}
          onCreated={(name, secret) => {
            setCreating(false);
            setShown({ name, secret });
            void client.invalidateQueries({ queryKey: aiKeys.tokens });
          }}
        />
      ) : null}
      {shown ? (
        <Modal
          open
          onOpenChange={(open) => !open && setShown(null)}
          title={t(`الرمز «${shown.name}»`, `Token “${shown.name}”`)}
          footer={<Button kind="primary" label={t("نسخته", "I copied it")} onClick={() => setShown(null)} />}
        >
          <Alert kind="warning" title={t("انسخه الآن، لن يظهر مرة أخرى.", "Copy it now; it is not shown again.")} />
          <div className="ai-conn__row">
            <code className="b2b-mono" dir="ltr">{shown.secret}</code>
            <Button kind="ghost" sm icon="copy" label={t("نسخ", "Copy")} onClick={() => copy(shown.secret, t("نُسخ الرمز", "Token copied"))} />
          </div>
        </Modal>
      ) : null}
      <ConfirmModal
        open={Boolean(revoking)}
        onOpenChange={(open) => !open && setRevoking(null)}
        tone="danger"
        title={t("إلغاء الرمز؟", "Revoke this token?")}
        message={t("يتوقف كل تطبيق يستخدمه فورًا.", "Every app using it stops at once.")}
        confirmLabel={t("إلغاء الرمز", "Revoke")}
        loading={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.token_id)}
      />
      <ErrorAlert error={revoke.error} />
    </Card>
  );
}

export function ScopeChecks({ offered, value, onChange }: { offered: string[]; value: string[]; onChange: (scopes: string[]) => void }) {
  const t = useT();
  return (
    <>
      <div className="ai-quick">
        <Button kind="ghost" sm label={t("القراءة فقط", "Read only")} onClick={() => onChange(offered.filter((s) => s.endsWith(":read")))} />
        <Button kind="ghost" sm label={t("الكل", "All")} onClick={() => onChange(offered)} />
      </div>
      <div className="tm-grid">
        {offered.map((s) => (
          <label key={s} className="tm-check">
            <input type="checkbox" checked={value.includes(s)} onChange={(e) => onChange(e.target.checked ? [...value, s] : value.filter((x) => x !== s))} />
            <span className="b2b-mono" dir="ltr">{s}</span>
          </label>
        ))}
      </div>
    </>
  );
}

export function CapabilityChecks({ offered, value, onChange }: { offered: string[]; value: string[]; onChange: (caps: string[]) => void }) {
  const lang = useLang();
  return (
    <div className="tm-grid">
      {offered.map((c) => (
        <label key={c} className="tm-check">
          <input type="checkbox" checked={value.includes(c)} onChange={(e) => onChange(e.target.checked ? [...value, c] : value.filter((x) => x !== c))} />
          <span>{CAPABILITY_TEXT[c]?.[lang] ?? c}<small className="b2b-mono" dir="ltr">{c}</small></span>
        </label>
      ))}
    </div>
  );
}

function TokenModal({
  offered, capabilities, canFull, canNever, onClose, onCreated,
}: { offered: string[]; capabilities: string[]; canFull: boolean; canNever: boolean; onClose: () => void; onCreated: (name: string, secret: string) => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(offered.filter((s) => s.endsWith(":read")));
  const [caps, setCaps] = useState<string[]>([]);
  const [full, setFull] = useState(false);
  const [term, setTerm] = useState("30");
  const create = useMutation({
    mutationFn: () =>
      ai.createToken({
        name: name.trim(), scopes: full ? [] : scopes, capabilities: full ? [] : caps, groups: [],
        days: term === "never" ? null : Number(term), never_expires: term === "never", full_access: full,
      }),
    onSuccess: (out) => onCreated(out.name, out.secret),
  });
  const terms: [string, string][] = [
    ["7", t("7 أيام", "7 days")], ["30", t("30 يومًا", "30 days")], ["90", t("90 يومًا", "90 days")],
    ...(canNever ? [["never", t("بلا تاريخ انتهاء", "No end date")] as [string, string]] : []),
  ];
  const valid = name.trim().length > 0 && (full || scopes.length > 0);
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={t("رمز وصول جديد", "New access token")}
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
          <Button kind="primary" label={t("إنشاء", "Create")} disabled={!valid || create.isPending} onClick={() => create.mutate()} />
        </>
      }
    >
      <div className="es-row es-row--2">
        <Field id="ai-name" label={t("الاسم", "Name")} value={name} onChange={setName} required placeholder="Claude Code · laptop" />
        <Field id="ai-term" label={t("المدة", "Term")} value={term} onChange={setTerm} options={terms} />
      </div>
      {canFull ? (
        <label className="tm-check ai-full">
          <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
          <span>
            <strong>{t("وصول كامل", "Full access")}</strong>
            <small>{t("كل صلاحياتك الحالية وكل القدرات. الإرسال والنشر يبقيان بخطوتي تجربة ثم تأكيد.", "All your current permissions and every capability. Sends and publishing still take a dry run, then a confirmation.")}</small>
          </span>
        </label>
      ) : null}
      {full ? (
        <Alert kind="warning" title={t("سيستطيع التطبيق فعل كل ما تستطيعه أنت.", "The app will be able to do everything you can.")} />
      ) : (
        <>
          <h4 className="tm-h">{t("الصلاحيات", "Permissions")}</h4>
          <ScopeChecks offered={offered} value={scopes} onChange={setScopes} />
          <h4 className="tm-h">{t("قدرات إضافية", "Extra capabilities")}</h4>
          <CapabilityChecks offered={capabilities} value={caps} onChange={setCaps} />
        </>
      )}
      {term === "never" ? <Alert kind="info" title={t("يبقى الرمز فعّالًا حتى تلغيه، أو تفقد صلاحية «بلا انتهاء».", "The token stays valid until you revoke it or lose the no-end-date permission.")} /> : null}
      <ErrorAlert error={create.error} />
    </Modal>
  );
}
