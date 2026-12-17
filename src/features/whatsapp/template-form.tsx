import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Alert, Button, Field, IconButton } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { whatsapp, whatsappProblems, type TemplateButton, type TemplateInput, type WhatsAppMessage } from "@/lib/api/whatsapp";
import { useT } from "@/lib/i18n";
import { useReview } from "@/features/whatsapp/review-confirm";
import { MessagePreview, MessageTextField } from "@/features/whatsapp/message-text";

type Props = {
  /** The draft being changed; none = a new template. */
  draft?: WhatsAppMessage;
  variables: { name: string; example: string }[];
  onClose: () => void;
};

const toKey = (value: string) => value.toLowerCase().replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "").replace(/^[^a-z]+/, "").slice(0, 40);

/** Write a template, save it as a draft or send it to Meta. */
export function TemplateForm({ draft, variables, onClose }: Props) {
  const t = useT();
  const client = useQueryClient();
  const [key, setKey] = useState(draft?.key ?? "");
  const [category, setCategory] = useState<TemplateInput["category"]>(draft?.category ?? "MARKETING");
  const [text, setText] = useState(draft?.versions[0].text ?? "");
  const [header, setHeader] = useState(draft?.header ?? "");
  const [footer, setFooter] = useState(draft?.footer ?? "");
  const [buttons, setButtons] = useState<TemplateButton[]>(draft?.buttons ?? []);
  const [removing, setRemoving] = useState(false);
  const refresh = () => void client.invalidateQueries({ queryKey: ["crm", "whatsapp"] });

  const content = (): TemplateInput => ({ category, text: text.trim(), header: header.trim() || null, footer: footer.trim() || null, buttons });
  const save = useMutation({
    mutationFn: async (submit: boolean) => {
      const body = content();
      if (!draft) return whatsapp.create({ ...body, key, submit });
      const saved = await whatsapp.updateDraft(draft.key, body);
      return submit ? whatsapp.submit(draft.key) : saved;
    },
    onSuccess: (out, submit) => {
      refresh();
      const refused = "submit_error" in out ? out.submit_error : null;
      if (refused) toast.error(t(`حُفظت المسودة، لكن لم تُرسل للمراجعة: ${refused}`, `The draft is saved, but it was not sent for review: ${refused}`));
      else toast.success(submit ? t("أُرسل القالب إلى Meta للمراجعة", "Sent to Meta for review") : t("حُفظت المسودة", "Draft saved"));
      onClose();
    },
    onError: refresh, // a draft may be saved even when sending it failed
  });
  const review = useReview(() => save.mutate(true));
  const remove = useMutation({
    mutationFn: () => whatsapp.removeMessage(draft!.key),
    onSuccess: () => { toast.success(t("حُذفت المسودة", "Draft deleted")); refresh(); onClose(); },
    onError: () => setRemoving(false),
  });

  const edit = <T,>(set: (value: T) => void) => (value: T) => { set(value); save.reset(); review.reset(); };
  const setButton = (index: number, patch: Partial<TemplateButton>) => edit(setButtons)(buttons.map((b, i) => (i === index ? { ...b, ...patch } : b)));
  // Meta wants each kind side by side: replies first, then links.
  const addButton = (type: TemplateButton["type"]) => edit(setButtons)([...buttons, { type, text: "", ...(type === "URL" ? { url: "" } : {}) }].sort((a, b) => Number(a.type === "URL") - Number(b.type === "URL")));
  const problems = review.problems.length ? review.problems : whatsappProblems(save.error ?? remove.error ?? review.error, t);
  const links = buttons.filter((b) => b.type === "URL").length;
  const busy = save.isPending || remove.isPending || review.checking;
  const ready = key.length >= 3 && text.trim() && buttons.every((b) => b.text.trim() && (b.type !== "URL" || b.url?.trim()));

  return (
    <Modal open onOpenChange={(open) => !open && onClose()} size="lg" title={draft ? t(`مسودة: ${draft.key}`, `Draft: ${draft.key}`) : t("قالب جديد", "New template")}>
      <div className="wa-edit">
        <div className="wa-form">
          {draft ? null : (
            <Field id="wa-key" label={t("اسم القالب", "Template name")} value={key} onChange={(v: string) => edit(setKey)(toKey(v))} required dir="ltr" placeholder="ramadan_offer"
              hint={t("حروف إنجليزية صغيرة وأرقام و _. لا يراه العميل ولا يتغير لاحقًا.", "Lowercase English letters, digits and _. Customers never see it, and it cannot change later.")} />
          )}
          <Field id="wa-category" label={t("النوع", "Category")} value={category} onChange={(v: string) => edit(setCategory)(v as TemplateInput["category"])}
            options={[["MARKETING", t("تسويقي: عروض ومتابعة", "Marketing: offers and follow-ups")], ["UTILITY", t("خدمي: تأكيد وتذكير", "Utility: confirmations and reminders")]]} />
          <Field id="wa-header" label={t("عنوان (اختياري)", "Header (optional)")} value={header} onChange={edit(setHeader)} maxLength={60} dir="auto" />
          <MessageTextField value={text} onChange={edit(setText)} variables={variables} invalid={problems.length > 0} />
          <Field id="wa-footer" label={t("تذييل (اختياري)", "Footer (optional)")} value={footer} onChange={edit(setFooter)} maxLength={60} dir="auto" />
          <fieldset className="wa-buttons">
            <legend className="ma-label">{t("أزرار (اختياري)", "Buttons (optional)")}</legend>
            {buttons.map((b, i) => (
              <div key={i} className="wa-buttons__row">
                <input className="ma-input" value={b.text} maxLength={25} dir="auto" onChange={(e) => setButton(i, { text: e.target.value })}
                  aria-label={b.type === "URL" ? t("نص زر الرابط", "Link button text") : t("نص زر الرد", "Reply button text")} placeholder={b.type === "URL" ? t("نص الرابط", "Link text") : t("نص الرد", "Reply text")} />
                {b.type === "URL" ? <input className="ma-input" type="url" value={b.url ?? ""} dir="ltr" placeholder="https://" aria-label={t("الرابط", "Link")} onChange={(e) => setButton(i, { url: e.target.value })} /> : null}
                <IconButton icon="x" label={t("إزالة الزر", "Remove button")} onClick={() => edit(setButtons)(buttons.filter((_, n) => n !== i))} />
              </div>
            ))}
            <div className="mt-slots__list">
              <button type="button" className="ma-chip" disabled={buttons.length >= 10} onClick={() => addButton("QUICK_REPLY")}>+ {t("زر رد", "Reply button")}</button>
              <button type="button" className="ma-chip" disabled={links >= 2 || buttons.length >= 10} onClick={() => addButton("URL")}>+ {t("زر رابط", "Link button")}</button>
            </div>
            {buttons.length > links ? <p className="b2b-muted">{t("ضغط زر الرد يُحسب ردًا من العميل: تتوقف رسائل المتابعة له وتُنشأ مهمة للمندوب.", "A tap on a reply button counts as a customer reply: their follow-ups stop and the rep gets a task.")}</p> : null}
          </fieldset>
        </div>
        <MessagePreview text={text} variables={variables} header={header} footer={footer} buttons={buttons} />
      </div>
      {text.includes("{meeting_") ? <Alert kind="info" title={t("متغيرات الاجتماع", "Meeting variables")}>{t("تعمل فقط في رحلة فيها اجتماع. في غيرها لا تُرسل الرسالة.", "They only work in a journey with a meeting. Elsewhere the message is not sent.")}</Alert> : null}
      {problems.length ? <Alert kind="danger" title={t("تعذّر الحفظ", "Couldn't save")}><ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul></Alert> : null}
      <div className="mt-summary">
        <p className="b2b-muted">{t("بعد الإرسال تراجعه Meta من دقائق إلى 24 ساعة، ولا يُستخدم قبل الموافقة.", "Once sent, Meta reviews it in minutes to 24 hours. It is not used before approval.")}</p>
        <div className="mt-summary__actions">
          {draft ? <Button kind="ghost" icon="trash" label={t("حذف", "Delete")} disabled={busy} onClick={() => setRemoving(true)} /> : null}
          <Button kind="soft" label={t("حفظ كمسودة", "Save draft")} disabled={!ready || busy} onClick={() => save.mutate(false)} />
          <Button kind="primary" icon="send" label={review.checking ? t("جارٍ الفحص…", "Checking…") : save.isPending ? t("جارٍ الحفظ…", "Saving…") : t("حفظ وإرسال للمراجعة", "Save and send for review")} disabled={!ready || busy} onClick={() => review.start({ ...content(), key })} />
        </div>
      </div>
      {review.dialog}
      <ConfirmModal open={removing} onOpenChange={setRemoving} title={t("حذف المسودة؟", "Delete the draft?")} message={t("لم تُرسل هذه المسودة إلى Meta، ولن يبقى منها شيء.", "This draft was never sent to Meta. Nothing of it will remain.")}
        loading={remove.isPending} onConfirm={() => remove.mutate()} />
    </Modal>
  );
}
