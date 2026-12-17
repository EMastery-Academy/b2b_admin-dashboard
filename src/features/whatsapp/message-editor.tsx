import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { whatsapp, whatsappProblems, type WhatsAppMessage, type WhatsAppVersion } from "@/lib/api/whatsapp";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { deleteBlocked, deleteEffect, removeBlocked } from "@/features/whatsapp/delete-template";
import { messageName, versionStatus } from "@/features/whatsapp/labels";
import { useReview } from "@/features/whatsapp/review-confirm";
import { MessagePreview, MessageTextField } from "@/features/whatsapp/message-text";

/** Edit one WhatsApp text: variables, a live preview with sample values, and its history. */
export function MessageEditor({ message, canEdit, onClose }: { message: WhatsAppMessage; canEdit: boolean; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const latest = message.versions[0].text ?? "";
  const [text, setText] = useState(latest);
  const [deleting, setDeleting] = useState<WhatsAppVersion | "all" | null>(null);
  const gone = message.versions[0].status === "DELETED";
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

  const review = useReview(() => save.mutate());
  const remove = useMutation({
    mutationFn: async (what: WhatsAppVersion | "all") => { await (what === "all" ? whatsapp.removeMessage(message.key) : whatsapp.removeVersion(message.key, what.version)); },
    onSuccess: () => {
      toast.success(t("حُذف القالب من واتساب", "Deleted from WhatsApp"));
      refresh();
      onClose();
    },
    onError: () => { setDeleting(null); refresh(); },
  });
  const problems = review.problems.length ? review.problems : whatsappProblems(save.error ?? restore.error ?? remove.error ?? review.error, t);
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
        <MessageTextField value={text} onChange={(next) => { setText(next); save.reset(); review.reset(); }} variables={message.variables} readOnly={!canEdit} invalid={problems.length > 0} />
        <MessagePreview text={text} variables={message.variables} header={message.header} footer={message.footer} buttons={message.buttons} />
      </div>
      {problems.length ? <Alert kind="danger" title={remove.error ? t("تعذّر الحذف", "Couldn't delete") : t("تعذّر الحفظ", "Couldn't save")}><ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul></Alert> : null}
      <details className="mt-more">
        <summary>{t(`سجل النصوص والحذف (${message.versions.length})`, `Text history and deletion (${message.versions.length})`)}</summary>
        <ol className="wa-history">
          {message.versions.map((v, index) => (
            <li key={v.version}>
              <div className="b2b-toolbar" style={{ margin: 0 }}>
                <strong>{v.version ? t(`نسخة ${v.version}`, `Version ${v.version}`) : t("النص الأصلي", "Original text")}</strong>
                <Badge def={versionStatus(v)} />
                {v.version === message.sending_version ? <Badge def={{ label: { ar: "تُرسل الآن", en: "Sending" }, tone: "info" }} /> : null}
                {v.created_at ? <span className="b2b-muted">{formatDateTime(v.created_at)}{v.created_by ? ` · ${v.created_by}` : ""}</span> : null}
                {canEdit && index > 0 && v.text && v.status !== "DELETED" ? <Button kind="ghost" sm icon="history" label={t("استخدم هذا النص", "Use this text")} disabled={restore.isPending} onClick={() => restore.mutate(v.version)} /> : null}
                {canEdit && v.can_delete ? <Button kind="ghost" sm icon="trash" label={t("حذف", "Delete")} disabled={remove.isPending} onClick={() => setDeleting(v)} /> : null}
              </div>
              <p className="wa-history__text" dir="auto">{v.text ?? t("النص محفوظ في SendPulse فقط.", "The text is stored in SendPulse only.")}</p>
              {canEdit && deleteBlocked(v, t) ? <p className="b2b-muted">{deleteBlocked(v, t)}</p> : null}
            </li>
          ))}
        </ol>
      </details>
      {canEdit && message.custom && removeBlocked(message, t) ? <p className="b2b-muted">{removeBlocked(message, t)}</p> : null}
      <div className="mt-summary">
        <p className="b2b-muted">{t("كل تعديل يراجعه فريق Meta، من دقائق إلى 24 ساعة.", "Meta reviews every change, in minutes to 24 hours.")}</p>
        <div className="mt-summary__actions">
          {canEdit && message.can_remove ? <Button kind="ghost" icon="trash" label={t("حذف القالب", "Delete template")} disabled={remove.isPending} onClick={() => setDeleting("all")} /> : null}
          <Button kind="ghost" label={t("إغلاق", "Close")} onClick={onClose} />
          {canEdit ? <Button kind="primary" icon="send" label={review.checking ? t("جارٍ الفحص…", "Checking…") : save.isPending ? t("جارٍ الإرسال…", "Sending…") : t("حفظ وإرسال إلى Meta", "Save and send to Meta")} disabled={!text.trim() || (text.trim() === latest.trim() && !gone) || save.isPending || review.checking} onClick={() => review.start({ key: message.key, new_text: true, category: message.category, text: text.trim(), header: null, footer: null, buttons: [] })} /> : null}
        </div>
      </div>
      {review.dialog}
      <ConfirmModal
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={deleting === "all" ? t("حذف القالب كاملًا؟", "Delete the whole template?") : t("حذف هذا النص من واتساب؟", "Delete this text from WhatsApp?")}
        message={deleting === "all" ? t("يُحذف القالب وكل نصوصه من واتساب. لا تستخدمه أي رحلة الآن.", "The template and all its texts are deleted from WhatsApp. Nothing uses it now.") : deleting ? deleteEffect(message, deleting, t) : ""}
        description={<>
          {t("لا يمكن التراجع، ولا يُستخدم اسم القالب مرة أخرى.", "This cannot be undone, and the template name cannot be used again.")}
          {deleting !== "all" && deleting?.version === 0 && message.made_in_sendpulse ? ` ${t("أُنشئ هذا القالب في SendPulse: تأكد أن لا حملة أخرى تستخدمه.", "This template was made in SendPulse: check that no other campaign uses it.")}` : null}
        </>}
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </Modal>
  );
}
