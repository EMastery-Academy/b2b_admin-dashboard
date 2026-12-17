import type { BadgeDef } from "@/components/ui/kit";
import type { WhatsAppMessage, WhatsAppVersion } from "@/lib/api/whatsapp";

type Text = { ar: string; en: string };

/** What each message is for, in the team's words. A key without a name is shown as is. */
export const MESSAGE_NAMES: Record<string, Text> = {
  sa_welcome: { ar: "ترحيب بعد التسجيل", en: "Welcome after registering" },
  sa_booked_card: { ar: "تأكيد الموعد", en: "Meeting confirmed" },
  meeting_moved: { ar: "تغيير الموعد", en: "Meeting moved" },
  sa_meeting_cancelled: { ar: "إلغاء الموعد", en: "Meeting cancelled" },
  sa_reminder_3h: { ar: "تذكير قبل 3 ساعات", en: "Reminder 3 hours before" },
  sa_reminder_15m: { ar: "تذكير قبل 15 دقيقة", en: "Reminder 15 minutes before" },
  sa_attended_thanks: { ar: "شكر بعد الاجتماع", en: "Thanks after the meeting" },
  sa_quote_1h: { ar: "بعد إرسال العرض بساعة", en: "1 hour after the quote" },
  sa_won: { ar: "ترحيب بالشريك", en: "Welcome, new partner" },
  sa_no_answer: { ar: "لم يرد على المكالمة", en: "Call not answered" },
  sa_nobooking_4h: { ar: "لم يحجز: بعد 4 ساعات", en: "No booking: after 4 hours" },
  sa_nobooking_d3: { ar: "لم يحجز: اليوم 3", en: "No booking: day 3" },
  sa_nobooking_d7: { ar: "لم يحجز: اليوم 7", en: "No booking: day 7" },
  sa_noshow_30m: { ar: "لم يحضر: بعد 30 دقيقة", en: "No-show: after 30 minutes" },
  sa_noshow_rebook: { ar: "لم يحضر: اليوم 3", en: "No-show: day 3" },
  sa_attended_quiet_d3: { ar: "حضر ولم يرد: اليوم 3", en: "Attended, quiet: day 3" },
  sa_attended_quiet_d8: { ar: "حضر ولم يرد: اليوم 8", en: "Attended, quiet: day 8" },
  sa_quote_followup: { ar: "متابعة العرض: اليوم 2", en: "Quote follow-up: day 2" },
  sa_quote_final: { ar: "متابعة العرض الأخيرة: اليوم 10", en: "Last quote follow-up: day 10" },
};

export const VARIABLE_NAMES: Record<string, Text> = {
  first_name: { ar: "الاسم الأول", en: "First name" },
  rep_name: { ar: "اسم المندوب", en: "Rep's name" },
  company: { ar: "الشركة", en: "Company" },
  meeting_date: { ar: "تاريخ الاجتماع", en: "Meeting date" },
  meeting_time: { ar: "وقت الاجتماع", en: "Meeting time" },
  meeting_at: { ar: "التاريخ والوقت", en: "Date and time" },
  meeting_when: { ar: "اليوم أو غدًا", en: "Today or tomorrow" },
  meeting_link: { ar: "رابط Google Meet", en: "Google Meet link" },
};

export const messageName = (m: WhatsAppMessage, lang: "ar" | "en") => MESSAGE_NAMES[m.key]?.[lang] ?? m.key;
export const variableName = (name: string, lang: "ar" | "en") => VARIABLE_NAMES[name]?.[lang] ?? name.replace("link:", lang === "ar" ? "رابط: " : "Link: ");

const META: Record<string, BadgeDef> = {
  APPROVED: { label: { ar: "معتمد من Meta", en: "Approved by Meta" }, tone: "success" },
  PENDING: { label: { ar: "بانتظار Meta", en: "Waiting for Meta" }, tone: "warning" },
  REJECTED: { label: { ar: "رفضته Meta", en: "Rejected by Meta" }, tone: "danger" },
  IN_APPEAL: { label: { ar: "قيد الاعتراض", en: "In appeal" }, tone: "warning" },
  PAUSED: { label: { ar: "أوقفته Meta مؤقتًا", en: "Paused by Meta" }, tone: "danger" },
  DISABLED: { label: { ar: "عطّلته Meta", en: "Disabled by Meta" }, tone: "danger" },
  PENDING_DELETION: { label: { ar: "قيد الحذف", en: "Being deleted" }, tone: "neutral" },
  DELETED: { label: { ar: "محذوف", en: "Deleted" }, tone: "neutral" },
};

export const metaStatus = (status: string): BadgeDef => META[status] ?? { label: { ar: status, en: status }, tone: "neutral" };

export const versionStatus = (v: WhatsAppVersion): BadgeDef =>
  v.status ? metaStatus(v.status) : { label: { ar: "لم يُقدَّم إلى Meta", en: "Not sent to Meta" }, tone: "neutral" };

export type MessageFilter = "all" | "draft" | "waiting" | "approved" | "rejected";

/** The list's filters: where the newest text of a message stands. */
export function messageState(m: WhatsAppMessage): Exclude<MessageFilter, "all"> | null {
  if (m.draft) return "draft";
  const status = m.versions.find((v) => v.status !== "DELETED")?.status;
  if (status === "APPROVED") return "approved";
  if (status === "PENDING" || status === "IN_APPEAL") return "waiting";
  return status ? "rejected" : null;
}

/** One badge per message: what customers get now, and whether a newer text is on its way. */
export function messageStatus(m: WhatsAppMessage, known: boolean): BadgeDef {
  if (!known) return { label: { ar: "الحالة غير معروفة", en: "Status unknown" }, tone: "neutral" };
  if (m.draft) return { label: { ar: "مسودة", en: "Draft" }, tone: "neutral" };
  const newest = m.versions.find((v) => v.status !== "DELETED");
  if (!newest) return { label: { ar: "محذوف من واتساب", en: "Deleted from WhatsApp" }, tone: "danger" };
  if (m.sending_version === newest.version) return { label: { ar: "تُرسل الآن", en: "Sending" }, tone: "success" };
  if (newest.status === "REJECTED") return { label: { ar: "رُفض النص الجديد", en: "New text rejected" }, tone: "danger" };
  if (m.sending_version !== null) return { label: { ar: "النص الجديد ينتظر Meta", en: "New text waiting for Meta" }, tone: "warning" };
  return { label: { ar: "لا تُرسل بعد", en: "Not sending yet" }, tone: "danger" };
}
