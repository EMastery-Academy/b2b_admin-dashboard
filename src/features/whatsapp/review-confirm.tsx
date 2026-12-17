import { useState } from "react";
import { useMutation } from "@tanstack/react-query";

import { ConfirmModal } from "@/components/ui/confirm-modal";
import { explainProblems, whatsapp, type ReviewWarning, type TemplateCheck } from "@/lib/api/whatsapp";
import { useT } from "@/lib/i18n";

const PARTS: Record<string, { ar: string; en: string }> = {
  header: { ar: "عنوان نصي", en: "a text header" },
  footer: { ar: "تذييل", en: "a footer" },
  reply_button: { ar: "زر رد", en: "a reply button" },
  link_button: { ar: "زر رابط", en: "a link button" },
};

function warningText(w: ReviewWarning, t: (ar: string, en?: string) => string): string {
  const parts = (w.parts ?? []).map((p) => PARTS[p] ?? { ar: p, en: p });
  switch (w.code) {
    case "short_text": return t("النص قصير. ترفض Meta الرسائل التي تكثر فيها المتغيرات مقارنة بطولها.", "The text is short. Meta rejects messages with too many variables for their length.");
    case "never_approved": return t(`لا يوجد على الرقم قالب معتمد فيه: ${parts.map((p) => p.ar).join("، ")}.`, `No approved template on this number has ${parts.map((p) => p.en).join(", ")}.`);
    case "test_wording": return t("يبدو النص تجريبيًا. أرسل إلى Meta الرسالة الحقيقية فقط.", "The text reads like a test. Only send Meta the real message.");
    default: return w.message;
  }
}

/**
 * Nothing goes to Meta without this step: the text is compared with the approved templates first, then
 * staff confirm, because a rejection emails the account's managers.
 */
export function useReview(onConfirmed: () => void) {
  const t = useT();
  const [warnings, setWarnings] = useState<ReviewWarning[] | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const check = useMutation({
    mutationFn: (body: TemplateCheck) => whatsapp.check(body),
    onSuccess: (out) => {
      if (out.problems.length) setProblems(explainProblems(out.problems, t));
      else setWarnings(out.warnings);
    },
  });
  const reset = () => { setProblems([]); check.reset(); };
  const dialog = (
    <ConfirmModal
      open={warnings !== null}
      onOpenChange={(open) => !open && setWarnings(null)}
      tone="warning"
      title={t("إرسال القالب إلى Meta؟", "Send this template to Meta?")}
      message={warnings?.length
        ? <>{t("قد ترفضه Meta للأسباب التالية:", "Meta may reject it:")}<span className="wa-warnings">{warnings.map((w) => <span key={w.code}>• {warningText(w, t)}</span>)}</span></>
        : t("لم يجد الفحص ملاحظات على النص.", "The check found no issues with this text.")}
      description={t("القرار النهائي لـ Meta. إذا رفضته يصل بريد إلى مديري حساب واتساب.", "The final decision is Meta's. If it is rejected, the WhatsApp account's managers get an email.")}
      confirmLabel={warnings?.length ? t("إرسال على أي حال", "Send anyway") : t("إرسال", "Send")}
      onConfirm={() => { setWarnings(null); onConfirmed(); }}
    />
  );
  return { start: (body: TemplateCheck) => { reset(); check.mutate(body); }, reset, checking: check.isPending, problems, error: check.error, dialog };
}
