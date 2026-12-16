import type { BadgeDef } from "@/components/ui/kit";
import type { Meeting, MeetingHost } from "@/lib/api/meetings";
import { meetingErrorCode } from "@/lib/api/meetings";

type T = (ar: string, en?: string) => string;

/** Meetings are agreed in Saudi time, wherever the staff member sits. Saudi Arabia has no DST. */
export const KSA = "Asia/Riyadh";
const KSA_OFFSET = "+03:00";

export const toStartIso = (day: string, time: string) => `${day}T${time}:00${KSA_OFFSET}`;

/** `YYYY-MM-DD` and `HH:MM` in Saudi time. */
export function ksaParts(iso: string | Date): { day: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: KSA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export function ksaDateTime(iso: string, lang: "ar" | "en"): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn-ca-gregory" : "en-GB", {
    timeZone: KSA, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true,
  }).format(new Date(iso));
}

/** The next working day (Sunday to Thursday) after today, in Saudi time. */
export function nextWorkingDay(now = new Date()): string {
  const day = new Date(`${ksaParts(now).day}T12:00:00Z`);
  do day.setUTCDate(day.getUTCDate() + 1);
  while (day.getUTCDay() === 5 || day.getUTCDay() === 6);
  return day.toISOString().slice(0, 10);
}

export const MEETING_STATUS: Record<Meeting["status"], BadgeDef> = {
  scheduled: { label: { ar: "مجدول", en: "Scheduled" }, tone: "info" },
  done: { label: { ar: "انتهى", en: "Past" }, tone: "neutral" },
  cancelled: { label: { ar: "ملغى", en: "Cancelled" }, tone: "danger" },
  failed: { label: { ar: "لم يُنشأ", en: "Not created" }, tone: "danger" },
};

export const HOST_STATUS: Record<MeetingHost["status"], BadgeDef> = {
  connected: { label: { ar: "مربوط", en: "Connected" }, tone: "success" },
  reconnect_needed: { label: { ar: "يحتاج إعادة ربط", en: "Reconnect needed" }, tone: "warning" },
  not_connected: { label: { ar: "غير مربوط", en: "Not connected" }, tone: "neutral" },
};

export const hostName = (host: MeetingHost | undefined, id?: number) => host?.name || host?.email || `#${host?.crm_user_id ?? id ?? "—"}`;

const ERRORS: Record<string, [string, string]> = {
  host_busy: ["المضيف مشغول في هذا الوقت.", "The host is busy at this time."],
  host_not_connected: ["المضيف لم يربط حساب Google بعد.", "The host has not connected Google yet."],
  reconnect_needed: ["انتهى وصول Google لهذا المضيف: أعد ربط حسابه.", "Google access ended for this host: connect the account again."],
  meeting_exists: ["لهذا العميل اجتماع مجدول بالفعل: عدّله بدلًا من إضافة آخر.", "This customer already has a scheduled meeting: change it instead."],
  conflict: ["غيّر شخص آخر هذا الاجتماع: أغلق النافذة وافتحها من جديد.", "Somebody else changed this meeting: close this window and open it again."],
  not_found: ["لم يعد السجل موجودًا.", "The record no longer exists."],
  calendar_error: ["لم يستجب تقويم Google. حاول بعد دقيقة.", "Google Calendar did not answer. Try again in a minute."],
  unavailable: ["جدولة Google Meet غير مهيأة على الخادم.", "Google Meet scheduling is not configured on the server."],
};

/** A sentence staff can act on; unknown errors keep the server's own message. */
export function meetingErrorText(error: unknown, t: T): string | null {
  if (!error) return null;
  const known = ERRORS[meetingErrorCode(error) ?? ""];
  if (known) return t(...known);
  const detail = (error as { details?: { detail?: { message?: string } } }).details?.detail;
  return detail?.message ?? (error instanceof Error ? error.message : t("حدث خطأ غير متوقع.", "Something went wrong."));
}
