import type { WhatsAppMessage, WhatsAppVersion } from "@/lib/api/whatsapp";

type T = (ar: string, en?: string) => string;

const namesOf = (uses: { name: { ar: string; en: string } }[]) => ({
  ar: [...new Set(uses.map((u) => u.name.ar))].join("، "),
  en: [...new Set(uses.map((u) => u.name.en))].join(", "),
});

/** Why this text cannot be deleted, in one sentence; null when it can. */
export function deleteBlocked(v: WhatsAppVersion, t: T): string | null {
  const blocked = v.delete_blocked_by;
  if (!blocked) return null;
  const names = namesOf(blocked.uses);
  switch (blocked.code) {
    case "last_text": return t(`لا يمكن حذفه: لا يوجد نص معتمد آخر يحل محله في ${names.ar}.`, `Cannot be deleted: no other approved text can replace it in ${names.en}.`);
    case "other_language": return t("لا يمكن حذفه: الاسم نفسه موجود بلغة أخرى، وقد تحذف Meta الاثنين.", "Cannot be deleted: the same name exists in another language, and Meta may delete both.");
    case "unknown": return t("تعذّر التحقق من استخدام القالب. حدّث الصفحة.", "Couldn't check what uses this template. Refresh the page.");
    default: return null; // not on WhatsApp: there is nothing to delete
  }
}

/** Why a whole template cannot be removed; null when it can. */
export function removeBlocked(m: WhatsAppMessage, t: T): string | null {
  if (m.can_remove) return null;
  if (!m.uses) return t("تعذّر التحقق من استخدام القالب. حدّث الصفحة.", "Couldn't check what uses this template. Refresh the page.");
  const names = namesOf(m.uses);
  return t(`لحذف القالب كاملًا أزله أولًا من: ${names.ar}.`, `To delete the whole template, first remove it from: ${names.en}.`);
}

/** What customers get after the deletion. */
export function deleteEffect(m: WhatsAppMessage, v: WhatsAppVersion, t: T): string {
  const next = v.replacement;
  if (!next) return t("هذا النص لا يُرسل الآن، فلن يتغير شيء على العملاء.", "This text is not being sent now, so nothing changes for customers.");
  if (next.message !== m.key) return t("سيستلم العملاء الرسالة البديلة لهذه الرسالة.", "Customers will get this message's fallback instead.");
  return next.version
    ? t(`سيستلم العملاء النسخة ${next.version} بدلًا منه.`, `Customers will get version ${next.version} instead.`)
    : t("سيستلم العملاء النص الأصلي بدلًا منه.", "Customers will get the original text instead.");
}
