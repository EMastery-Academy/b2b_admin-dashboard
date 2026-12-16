import type { Text } from "@/features/flows/model";

/** What each journey email is for, in the team's words. A key without a name is shown as is. */
export const EMAIL_NAMES: Record<string, Text> = {
  lead_welcome: { ar: "ترحيب بعد التسجيل", en: "Welcome after registering" },
  nobooking_d1: { ar: "لم يحجز: اليوم 1", en: "No booking: day 1" },
  nobooking_video_d5: { ar: "لم يحجز: فيديو اليوم 5", en: "No booking: video, day 5" },
  nobooking_close_d10: { ar: "لم يحجز: رسالة الإغلاق", en: "No booking: closing email" },
  meeting_confirmed: { ar: "تأكيد الموعد", en: "Meeting confirmed" },
  meeting_reminder_24h: { ar: "تذكير قبل الموعد بيوم", en: "Reminder a day before" },
  noshow_reschedule: { ar: "لم يحضر: موعد جديد", en: "No-show: a new time" },
  noshow_video_w1: { ar: "لم يحضر: فيديو الأسبوع 1", en: "No-show: video, week 1" },
  attended_thanks: { ar: "شكر بعد الاجتماع", en: "Thanks after the meeting" },
  attended_quiet_question_d5: { ar: "حضر ولم يرد: سؤال", en: "Attended, quiet: a question" },
  attended_quiet_options_d12: { ar: "حضر ولم يرد: خيارات", en: "Attended, quiet: options" },
  proposal_sent: { ar: "إرسال العرض", en: "Proposal sent" },
  proposal_followup: { ar: "متابعة العرض", en: "Proposal follow-up" },
  quote_quiet_close_d15: { ar: "متابعة العرض: رسالة الإغلاق", en: "Quote follow-up: closing email" },
  deal_won: { ar: "ترحيب بالشريك", en: "Welcome, new partner" },
  nurture_1: { ar: "توعية 1", en: "Nurture 1" },
  nurture_2: { ar: "توعية 2", en: "Nurture 2" },
  nurture_3: { ar: "توعية 3 (فيديو د. ثابت)", en: "Nurture 3 (Dr. Thabet video)" },
};
