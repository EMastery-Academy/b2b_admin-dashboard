import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";

import { Alert, Badge, Button, Card, ErrorAlert, Loading } from "@/components/ui/kit";
import { whatsapp, whatsappKeys, type WhatsAppMessage } from "@/lib/api/whatsapp";
import { useLang, useT } from "@/lib/i18n";
import { messageName, messageState, messageStatus, type MessageFilter } from "@/features/whatsapp/labels";
import { MessageEditor } from "@/features/whatsapp/message-editor";
import { TemplateForm } from "@/features/whatsapp/template-form";

const FILTERS: [MessageFilter, string, string][] = [
  ["all", "الكل", "All"],
  ["draft", "مسودة", "Draft"],
  ["waiting", "بانتظار Meta", "Waiting"],
  ["approved", "معتمد", "Approved"],
  ["rejected", "مرفوض أو موقوف", "Rejected or stopped"],
];

const text = (m: WhatsAppMessage) => (m.versions.find((v) => v.version === m.sending_version) ?? m.versions[0]).text;

/** Every message customers can get on WhatsApp, with its text. `?message=<key>` opens one. */
export function MessagesCard({ canEdit }: { canEdit: boolean }) {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [refreshing, setRefreshing] = useState(false);
  const list = useQuery({ queryKey: whatsappKeys.messages, queryFn: () => whatsapp.messages() });
  const [filter, setFilter] = useState<MessageFilter>("all");
  const [creating, setCreating] = useState(false);
  const all = list.data?.messages ?? [];
  const rows = filter === "all" ? all : all.filter((m) => messageState(m) === filter);
  const variables = list.data?.template_variables ?? [];
  const used = rows.filter((m) => m.used_in.length || m.custom);
  const spare = rows.filter((m) => !m.used_in.length && !m.custom);
  const open = all.find((m) => m.key === params.get("message"));
  const select = (key: string | null) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (key) next.set("message", key);
      else next.delete("message");
      return next;
    }, { replace: true });
  const refresh = async () => {
    setRefreshing(true);
    try {
      client.setQueryData(whatsappKeys.messages, await whatsapp.messages(true));
    } finally {
      setRefreshing(false);
    }
  };
  const row = (m: WhatsAppMessage) => (
    <li key={m.key}>
      <button type="button" className="wa-row" onClick={() => select(m.key)}>
        <span className="wa-row__head"><strong>{messageName(m, lang)}</strong> <Badge def={messageStatus(m, !list.data?.provider_error)} /></span>
        <span className="b2b-muted wa-row__text" dir="auto">{text(m) ?? t("النص محفوظ في SendPulse فقط", "The text is stored in SendPulse only")}</span>
      </button>
    </li>
  );

  return (
    <Card
      title={t("نصوص الرسائل", "Message texts")}
      className="b2b-section"
      actions={
        <div className="b2b-toolbar" style={{ margin: 0 }}>
          <Button kind="ghost" sm icon="refresh" label={t("تحديث الموافقات", "Refresh approvals")} disabled={refreshing} onClick={() => void refresh()} />
          {canEdit ? <Button kind="primary" sm icon="plus" label={t("قالب جديد", "New template")} disabled={!list.data || Boolean(list.data.provider_error)} onClick={() => setCreating(true)} /> : null}
        </div>
      }
    >
      <ErrorAlert error={list.error} />
      {list.data?.provider_error ? <Alert kind="warning" title={t("تعذّرت قراءة الموافقات من SendPulse", "Couldn't read approvals from SendPulse")}>{list.data.provider_error}</Alert> : null}
      {list.isLoading ? <Loading /> : null}
      {list.data && !list.data.provider_error ? (
        <div className="wa-filters" role="group" aria-label={t("تصفية حسب الحالة", "Filter by status")}>
          {FILTERS.map(([value, ar, en]) => <button key={value} type="button" className="ma-chip" aria-pressed={filter === value} onClick={() => setFilter(value)}>{t(ar, en)}</button>)}
        </div>
      ) : null}
      {list.data && !rows.length ? <p className="b2b-muted">{t("لا توجد رسائل بهذه الحالة.", "No messages with this status.")}</p> : null}
      <ul className="wa-list">{used.map(row)}</ul>
      {spare.length ? (
        <details className="mt-more" open={filter !== "all" || undefined} key={filter}>
          <summary>{t(`رسائل لا تستخدمها الرحلات الآن (${spare.length})`, `Messages the journeys do not use now (${spare.length})`)}</summary>
          <ul className="wa-list">{spare.map(row)}</ul>
        </details>
      ) : null}
      {creating ? <TemplateForm variables={variables} onClose={() => setCreating(false)} /> : null}
      {open?.draft && canEdit ? <TemplateForm key={open.key} draft={open} variables={variables} onClose={() => select(null)} /> : open ? <MessageEditor key={`${open.key}:${open.versions[0].version}`} message={open} canEdit={canEdit} onClose={() => select(null)} /> : null}
    </Card>
  );
}
