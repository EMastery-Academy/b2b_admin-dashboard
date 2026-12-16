import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button } from "@/components/ui/kit";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { whatsapp, whatsappProblems, type WhatsAppMessage } from "@/lib/api/whatsapp";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { messageName, variableName, versionStatus } from "@/features/whatsapp/labels";

const LIMIT = 1024;

/** Edit one WhatsApp text: variables, a live preview with sample values, and its history. */
export function MessageEditor({ message, canEdit, onClose }: { message: WhatsAppMessage; canEdit: boolean; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = message.versions[0].text ?? "";
  const [text, setText] = useState(latest);
  const refresh = () => void client.invalidateQueries({ queryKey: ["crm", "whatsapp"] });

  const save = useMutation({
    mutationFn: () => whatsapp.save(message.key, text.trim()),
    onSuccess: () => {
      toast.success(t("أُرسل النص إلى Meta للاعتماد. العملاء يستلمون النص الحالي حتى الموافقة.", "Sent to Meta for approval. Customers keep getting the current text until then."));
      refresh();
      onClose();
    },
  });
  const restore = useMutation({
    mutationFn: (version: number) => whatsapp.restore(message.key, version),
    onSuccess: () => {
      toast.success(t("أُعيد النص السابق", "The earlier text is back"));
      refresh();
      onClose();
    },
  });

  const insert = (name: string) => {
    const el = box.current;
    const at = el?.selectionStart ?? text.length;
    const tag = `{${name}}`;
    setText(text.slice(0, at) + tag + text.slice(el?.selectionEnd ?? at));
    save.reset();
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + tag.length, at + tag.length); });
  };
  const sample = message.variables.reduce((out, v) => out.replaceAll(`{${v.name}}`, v.example), text);
  const problems = whatsappProblems(save.error ?? restore.error, t);
  const sending = message.versions.find((v) => v.version === message.sending_version);

  return (
    <Modal open onOpenChange={(open) => !open && onClose()} size="lg" title={messageName(message, lang)}>
      {message.versions[0].status === "REJECTED" ? (
        <Alert kind="danger" title={t("رفضت Meta آخر نص", "Meta rejected the latest text")}>
          {message.versions[0].reason ? <p>{message.versions[0].reason}</p> : null}
          {t("عدّل النص وأرسله من جديد.", "Change the text and send it again.")}
        </Alert>
      ) : sending && sending.version !== message.versions[0].version ? (
        <Alert kind="info" title={t("النص الأحدث ينتظر موافقة Meta", "The latest text is waiting for Meta")}>{t("يستلم العملاء النص السابق حتى الموافقة، ثم يتبدل تلقائيًا.", "Customers get the earlier text until it is approved, then it switches by itself.")}</Alert>
      ) : null}
      <div className="wa-edit">
        <div>
          <label className="ma-label" htmlFor="wa-text">{t("نص الرسالة", "Message text")}</label>
          <textarea id="wa-text" ref={box} className="ma-input ma-textarea" rows={9} maxLength={LIMIT} value={text} readOnly={!canEdit} aria-describedby="wa-help" aria-invalid={problems.length > 0} onChange={(e) => { setText(e.target.value); save.reset(); }} />
          <p id="wa-help" className="b2b-muted">{text.length} / {LIMIT} · {t("لا تبدأ الرسالة ولا تنتهي بمتغير.", "The text cannot start or end with a variable.")}</p>
          {canEdit ? (
            <div className="mt-slots__list" role="group" aria-label={t("إضافة متغير", "Insert a variable")}>
              {message.variables.map((v) => (
                <button key={v.name} type="button" className="ma-chip" onClick={() => insert(v.name)}>+ {variableName(v.name, lang)}</button>
              ))}
            </div>
          ) : null}
        </div>
        <div>
          <p className="ma-label">{t("كما يراها العميل", "As the customer sees it")}</p>
          <div className="wa-preview"><p className="wa-bubble" dir="auto">{sample || "…"}</p></div>
        </div>
      </div>
      {problems.length ? <Alert kind="danger" title={t("تعذّر الحفظ", "Couldn't save")}><ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul></Alert> : null}
      <details className="mt-more">
        <summary>{t(`سجل النصوص (${message.versions.length})`, `Text history (${message.versions.length})`)}</summary>
        <ol className="wa-history">
          {message.versions.map((v, index) => (
            <li key={v.version}>
              <div className="b2b-toolbar" style={{ margin: 0 }}>
                <strong>{v.version ? t(`نسخة ${v.version}`, `Version ${v.version}`) : t("النص الأصلي", "Original text")}</strong>
                <Badge def={versionStatus(v)} />
                {v.version === message.sending_version ? <Badge def={{ label: { ar: "تُرسل الآن", en: "Sending" }, tone: "info" }} /> : null}
                {v.created_at ? <span className="b2b-muted">{formatDateTime(v.created_at)}{v.created_by ? ` · ${v.created_by}` : ""}</span> : null}
                {canEdit && index > 0 && v.text ? <Button kind="ghost" sm icon="history" label={t("استخدم هذا النص", "Use this text")} disabled={restore.isPending} onClick={() => restore.mutate(v.version)} /> : null}
              </div>
              <p className="wa-history__text" dir="auto">{v.text ?? t("النص محفوظ في SendPulse فقط.", "The text is stored in SendPulse only.")}</p>
            </li>
          ))}
        </ol>
      </details>
      <div className="mt-summary">
        <p className="b2b-muted">{t("كل تعديل يراجعه فريق Meta، من دقائق إلى 24 ساعة.", "Meta reviews every change, in minutes to 24 hours.")}</p>
        <div className="mt-summary__actions">
          <Button kind="ghost" label={t("إغلاق", "Close")} onClick={onClose} />
          {canEdit ? <Button kind="primary" icon="send" label={save.isPending ? t("جارٍ الإرسال…", "Sending…") : t("حفظ وإرسال إلى Meta", "Save and send to Meta")} disabled={!text.trim() || text.trim() === latest.trim() || save.isPending} onClick={() => save.mutate()} /> : null}
        </div>
      </div>
    </Modal>
  );
}
