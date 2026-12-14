import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, Empty, ErrorAlert, Field, Loading, PageHead, type BadgeDef } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { StatusBadge } from "@/features/crm/ui";
import { useAuth, useCan } from "@/lib/auth/store";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import {
  webhookKeys,
  webhooks,
  type WebhookSubscription,
  type WebhookSubscriptionInput,
} from "@/lib/api/webhooks";

const SET: BadgeDef = { label: { ar: "السر مضبوط", en: "Secret set" }, tone: "success" };
const UNSET: BadgeDef = { label: { ar: "بلا سر", en: "No secret" }, tone: "warning" };
const ACTIVE: BadgeDef = { label: { ar: "فعّال", en: "Active" }, tone: "success" };
const PAUSED: BadgeDef = { label: { ar: "موقوف", en: "Paused" }, tone: "neutral" };

function copy(text: string, done: string) {
  void navigator.clipboard?.writeText(text).then(() => toast.success(done));
}

/** Webhooks hub: who sends us webhooks, the event outbox, and the URLs we send signed events to. */
export default function WebhooksPage() {
  const t = useT();
  const kind = useAuth((s) => s.kind);
  if (kind !== "b2b")
    return (
      <>
        <PageHead title={t("الويب هوكس", "Webhooks")} />
        <Alert kind="info" title={t("متاح على خادم B2B فقط.", "Available on the B2B backend only.")} />
      </>
    );
  return (
    <>
      <PageHead
        title={t("الويب هوكس", "Webhooks")}
        sub={t("المستقبِلات الواردة، طابور الأحداث، والاشتراكات الصادرة الموقّعة", "Inbound receivers, the event outbox, and signed outbound subscriptions")}
      />
      <Receivers />
      <Subscriptions />
      <Outbox />
    </>
  );
}

function Receivers() {
  const t = useT();
  const sources = useQuery({ queryKey: webhookKeys.sources, queryFn: webhooks.sources });
  return (
    <Card title={t("المستقبِلات الواردة", "Inbound receivers")} className="b2b-section">
      <p className="b2b-muted">
        {t(
          "أسرار المستقبِلات في متغيرات البيئة: تظهر هنا حالتها فقط. تغييرها يتم في البيئة ثم إعادة النشر. أحداث CRM تُعاد معالجتها من صفحة التكاملات (زر «إعادة المعالجة») أو عبر الذكاء الاصطناعي.",
          "Receiver secrets live in the environment: only whether each is set shows here. Change them in the env and redeploy. Replay CRM events from the Integrations page (Replay button) or through AI.",
        )}
      </p>
      {sources.isLoading ? <Loading /> : <ErrorAlert error={sources.error} />}
      {sources.data ? (
        <div className="ma-table-wrap"><table className="ma-table">
          <thead>
            <tr>
              <th>{t("المصدر", "Source")}</th>
              <th>{t("المسار", "Path")}</th>
              <th>{t("السر", "Secret")}</th>
              <th>{t("آخر 24 ساعة", "Last 24 h")}</th>
              <th>{t("آخر استلام", "Last received")}</th>
            </tr>
          </thead>
          <tbody>
            {sources.data.map((s) => (
              <tr key={s.source}>
                <td>
                  <strong>{s.source}</strong>
                  <div className="b2b-muted">{s.purpose}</div>
                </td>
                <td><code className="b2b-mono" dir="ltr">{s.path}</code></td>
                <td>
                  <Badge def={s.secret_set ? SET : UNSET} />
                  <div className="b2b-mono b2b-muted" dir="ltr">{s.secret_env}</div>
                </td>
                <td>
                  {Object.keys(s.last_24h).length
                    ? Object.entries(s.last_24h).map(([status, n]) => (
                        <span key={status} className="wh-count"><StatusBadge status={status} /> {formatNumber(n)}</span>
                      ))
                    : <span className="b2b-muted">{s.logged_as === "inbound events" ? "—" : s.logged_as}</span>}
                </td>
                <td>{s.last_received_at ? formatDateTime(s.last_received_at) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      ) : null}
    </Card>
  );
}

type Pending = { kind: "rotate" | "delete"; sub: WebhookSubscription };

function Subscriptions() {
  const t = useT();
  const client = useQueryClient();
  const canManage = useCan("webhooks.manage");
  const events = useQuery({ queryKey: webhookKeys.events, queryFn: webhooks.events });
  const list = useQuery({ queryKey: webhookKeys.list, queryFn: webhooks.list });
  const deliveries = useQuery({ queryKey: webhookKeys.deliveries, queryFn: () => webhooks.deliveries({ limit: 30 }) });
  const [editing, setEditing] = useState<WebhookSubscription | "new" | null>(null);
  const [secret, setSecret] = useState<{ name: string; value: string } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  const refresh = () => {
    void client.invalidateQueries({ queryKey: webhookKeys.list });
    void client.invalidateQueries({ queryKey: webhookKeys.deliveries });
  };
  const test = useMutation({
    mutationFn: (id: string) => webhooks.test(id),
    onSuccess: (out) => {
      if (out.ok) toast.success(t(`وصل (${out.response_status})`, `Delivered (${out.response_status})`));
      else toast.error(t(`فشل: ${out.response_status ?? out.error}`, `Failed: ${out.response_status ?? out.error}`));
      refresh();
    },
  });
  const toggle = useMutation({ mutationFn: (s: WebhookSubscription) => webhooks.update(s.subscription_id, { active: !s.active }), onSuccess: refresh });
  const act = useMutation({
    mutationFn: async (p: Pending) => (p.kind === "rotate" ? webhooks.rotate(p.sub.subscription_id) : webhooks.remove(p.sub.subscription_id)),
    onSuccess: (out, p) => {
      setPending(null);
      if (p.kind === "rotate" && out) setSecret({ name: p.sub.name, value: (out as { signing_secret: string }).signing_secret });
      refresh();
    },
  });
  const names = new Map((list.data ?? []).map((s) => [s.subscription_id.toLowerCase(), s.name]));

  return (
    <Card
      title={t("الاشتراكات الصادرة", "Outbound subscriptions")}
      className="b2b-section"
      actions={canManage ? <Button kind="primary" sm icon="plus" label={t("اشتراك جديد", "New subscription")} onClick={() => setEditing("new")} /> : null}
    >
      {events.data && !events.data.enabled ? (
        <Alert kind="warning" title={t("الإرسال الصادر متوقف (WEBHOOKS_OUTBOUND_ENABLED=false).", "Outbound sending is off (WEBHOOKS_OUTBOUND_ENABLED=false).")} />
      ) : null}
      <p className="b2b-muted">
        {t("كل طلب موقّع: ", "Every request is signed: ")}
        <code className="b2b-mono" dir="ltr">{events.data?.signature}</code>
      </p>
      {list.isLoading ? <Loading /> : <ErrorAlert error={list.error} />}
      {list.data && !list.data.length ? <Empty text={t("لا اشتراكات بعد.", "No subscriptions yet.")} icon="link" /> : null}
      {list.data?.length ? (
        <div className="ma-table-wrap"><table className="ma-table">
          <thead>
            <tr>
              <th>{t("الاسم", "Name")}</th>
              <th>{t("الرابط", "URL")}</th>
              <th>{t("الأحداث", "Events")}</th>
              <th>{t("الحالة", "Status")}</th>
              {canManage ? <th /> : null}
            </tr>
          </thead>
          <tbody>
            {list.data.map((s) => (
              <tr key={s.subscription_id}>
                <td><strong>{s.name}</strong></td>
                <td><code className="b2b-mono" dir="ltr">{s.url}</code></td>
                <td className="b2b-mono" dir="ltr">{s.events.join(", ")}</td>
                <td><Badge def={s.active ? ACTIVE : PAUSED} /></td>
                {canManage ? (
                  <td className="wh-actions">
                    <Button kind="ghost" sm icon="send" label={t("تجربة", "Test")} disabled={test.isPending} onClick={() => test.mutate(s.subscription_id)} />
                    <Button kind="ghost" sm icon="edit" label={t("تعديل", "Edit")} onClick={() => setEditing(s)} />
                    <Button kind="ghost" sm icon={s.active ? "clock" : "play"} label={s.active ? t("إيقاف", "Pause") : t("تشغيل", "Resume")} onClick={() => toggle.mutate(s)} />
                    <Button kind="ghost" sm icon="key" label={t("تدوير السر", "Rotate secret")} onClick={() => setPending({ kind: "rotate", sub: s })} />
                    <Button kind="ghost" sm icon="trash" label={t("حذف", "Delete")} onClick={() => setPending({ kind: "delete", sub: s })} />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table></div>
      ) : null}
      <ErrorAlert error={test.error ?? toggle.error ?? act.error} />

      <h4 className="tm-h">{t("آخر التسليمات", "Recent deliveries")}</h4>
      {deliveries.data?.length ? (
        <div className="ma-table-wrap"><table className="ma-table">
          <thead>
            <tr>
              <th>{t("الوقت", "Time")}</th>
              <th>{t("الاشتراك", "Subscription")}</th>
              <th>{t("الحدث", "Event")}</th>
              <th>{t("الحالة", "Status")}</th>
              <th>HTTP</th>
              <th>{t("المحاولات", "Attempts")}</th>
              <th>{t("الخطأ", "Error")}</th>
            </tr>
          </thead>
          <tbody>
            {deliveries.data.map((d) => (
              <tr key={d.delivery_id}>
                <td>{formatDateTime(d.updated_at)}</td>
                <td>{names.get(d.subscription_id.toLowerCase()) ?? "—"}</td>
                <td className="b2b-mono" dir="ltr">{d.event_name}</td>
                <td><StatusBadge status={d.status} /></td>
                <td className="ma-num">{d.response_status ?? "—"}</td>
                <td className="ma-num">{d.attempts}</td>
                <td>{d.error ? <span style={{ color: "var(--danger)" }}>{d.error}</span> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      ) : <p className="b2b-muted">{t("لا تسليمات بعد.", "No deliveries yet.")}</p>}

      {editing ? (
        <SubscriptionModal
          sub={editing === "new" ? null : editing}
          options={events.data?.events ?? []}
          onClose={() => setEditing(null)}
          onSaved={(name, signing) => {
            setEditing(null);
            if (signing) setSecret({ name, value: signing });
            refresh();
          }}
        />
      ) : null}
      {secret ? (
        <Modal
          open
          onOpenChange={(open) => !open && setSecret(null)}
          title={t(`سر التوقيع «${secret.name}»`, `Signing secret “${secret.name}”`)}
          footer={<Button kind="primary" label={t("نسخته", "I copied it")} onClick={() => setSecret(null)} />}
        >
          <Alert kind="warning" title={t("انسخه الآن وسلّمه لمطوّر الجهة المستقبِلة، لن يظهر مرة أخرى.", "Copy it now for the receiving developer; it is not shown again.")} />
          <div className="ai-conn__row">
            <code className="b2b-mono" dir="ltr">{secret.value}</code>
            <Button kind="ghost" sm icon="copy" label={t("نسخ", "Copy")} onClick={() => copy(secret.value, t("نُسخ السر", "Secret copied"))} />
          </div>
        </Modal>
      ) : null}
      <ConfirmModal
        open={pending?.kind === "rotate"}
        onOpenChange={(open) => !open && setPending(null)}
        tone="warning"
        title={t("تدوير سر التوقيع؟", "Rotate the signing secret?")}
        message={t("يتوقف السر الحالي فورًا، فترفض الجهة المستقبِلة التسليمات حتى تُحدّث سرّها.", "The current secret stops at once: the receiver rejects deliveries until it is updated.")}
        confirmLabel={t("تدوير", "Rotate")}
        loading={act.isPending}
        onConfirm={() => pending && act.mutate(pending)}
      />
      <ConfirmModal
        open={pending?.kind === "delete"}
        onOpenChange={(open) => !open && setPending(null)}
        tone="danger"
        title={t("حذف الاشتراك؟", "Delete this subscription?")}
        message={t("يتوقف الإرسال إلى هذا الرابط نهائيًا. للإيقاف المؤقت استخدم «إيقاف».", "Sending to this URL stops for good. Use Pause to stop for now.")}
        confirmLabel={t("حذف", "Delete")}
        loading={act.isPending}
        onConfirm={() => pending && act.mutate(pending)}
      />
    </Card>
  );
}

function SubscriptionModal({
  sub, options, onClose, onSaved,
}: { sub: WebhookSubscription | null; options: { name: string; description: string }[]; onClose: () => void; onSaved: (name: string, secret?: string) => void }) {
  const t = useT();
  const [name, setName] = useState(sub?.name ?? "");
  const [url, setUrl] = useState(sub?.url ?? "https://");
  const [all, setAll] = useState(!sub || sub.events.includes("*"));
  const [picked, setPicked] = useState<string[]>(sub && !sub.events.includes("*") ? sub.events : []);
  const save = useMutation({
    mutationFn: async () => {
      const body: WebhookSubscriptionInput = { name: name.trim(), url: url.trim(), events: all ? ["*"] : picked };
      if (sub) return { ...(await webhooks.update(sub.subscription_id, body)), signing_secret: undefined };
      return webhooks.create(body);
    },
    onSuccess: (out) => onSaved(out.name, out.signing_secret),
  });
  const valid = name.trim() && /^https?:\/\/.+/.test(url.trim()) && (all || picked.length > 0);
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={sub ? t("تعديل الاشتراك", "Edit subscription") : t("اشتراك صادر جديد", "New outbound subscription")}
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
          <Button kind="primary" label={t("حفظ", "Save")} disabled={!valid || save.isPending} onClick={() => save.mutate()} />
        </>
      }
    >
      <div className="es-row es-row--2">
        <Field id="wh-name" label={t("الاسم", "Name")} value={name} onChange={setName} required placeholder="Partner CRM" />
        <Field id="wh-url" label={t("الرابط (https)", "URL (https)")} value={url} onChange={setUrl} required dir="ltr" />
      </div>
      <label className="tm-check ai-full">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
        <span><strong>{t("كل الأحداث", "All events")}</strong><small>{t("ويشمل أي حدث يُضاف لاحقًا.", "Including events added later.")}</small></span>
      </label>
      {!all ? (
        <div className="tm-grid">
          {options.map((o) => (
            <label key={o.name} className="tm-check">
              <input type="checkbox" checked={picked.includes(o.name)} onChange={(e) => setPicked(e.target.checked ? [...picked, o.name] : picked.filter((x) => x !== o.name))} />
              <span>{o.description}<small className="b2b-mono" dir="ltr">{o.name}</small></span>
            </label>
          ))}
        </div>
      ) : null}
      <ErrorAlert error={save.error} />
    </Modal>
  );
}

function Outbox() {
  const t = useT();
  const client = useQueryClient();
  const canManage = useCan("webhooks.manage");
  const [status, setStatus] = useState("dead");
  const rows = useQuery({ queryKey: webhookKeys.outbox(status), queryFn: () => webhooks.outbox({ status: status || undefined, limit: 50 }) });
  const retry = useMutation({
    mutationFn: (id: number) => webhooks.retry(id),
    onSuccess: () => {
      toast.success(t("أُعيد للطابور", "Queued again"));
      void client.invalidateQueries({ queryKey: ["webhooks", "outbox"] });
    },
  });
  return (
    <Card
      title={t("طابور الأحداث (outbox)", "Event outbox")}
      className="b2b-section"
      actions={
        <Field
          id="wh-outbox-status"
          label={t("الحالة", "Status")}
          value={status}
          onChange={setStatus}
          options={[["dead", t("متوقفة", "Dead")], ["pending", t("بانتظار", "Pending")], ["done", t("تمت", "Done")], ["", t("الكل", "All")]]}
        />
      }
    >
      <p className="b2b-muted">
        {t("أحداث بين الوحدات وإلى الاشتراكات الصادرة، مع إعادة المحاولة تلقائيًا. «متوقفة» استنفدت المحاولات.", "Events between modules and to outbound subscriptions, retried automatically. “Dead” rows ran out of attempts.")}
      </p>
      {rows.isLoading ? <Loading /> : <ErrorAlert error={rows.error ?? retry.error} />}
      {rows.data && !rows.data.length ? <Empty text={t("لا شيء هنا.", "Nothing here.")} /> : null}
      {rows.data?.length ? (
        <div className="ma-table-wrap"><table className="ma-table">
          <thead>
            <tr>
              <th>#</th>
              <th>{t("الحدث", "Event")}</th>
              <th>{t("المشترك", "Subscriber")}</th>
              <th>{t("الحالة", "Status")}</th>
              <th>{t("المحاولات", "Attempts")}</th>
              <th>{t("الخطأ", "Error")}</th>
              {canManage ? <th /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.data.map((r) => (
              <tr key={r.outbox_id}>
                <td className="ma-num">{r.outbox_id}</td>
                <td className="b2b-mono" dir="ltr">{r.event_name}<div className="b2b-muted">{formatDateTime(r.occurred_at)}</div></td>
                <td className="b2b-mono" dir="ltr">{r.subscriber.split(":").pop()}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="ma-num">{r.attempts}</td>
                <td>{r.last_error ? <span style={{ color: "var(--danger)" }}>{r.last_error.slice(0, 160)}</span> : "—"}</td>
                {canManage ? (
                  <td>{r.status !== "done" ? <Button kind="ghost" sm icon="refresh" label={t("إعادة", "Retry")} disabled={retry.isPending} onClick={() => retry.mutate(r.outbox_id)} /> : null}</td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table></div>
      ) : null}
    </Card>
  );
}
