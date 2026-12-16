import { ApiError, apiGet, apiPost } from "@/lib/api/client";

/** WhatsApp message texts (`/admin/crm/whatsapp/messages`, b2b_backend only). */

export type WhatsAppVersion = {
  version: number; // 0 = the built-in text
  template: string;
  text: string | null;
  status: string | null; // Meta: APPROVED | PENDING | REJECTED …; null = not on the bot, or unknown
  reason: string | null;
  restored_from: number | null;
  created_by: string | null;
  created_at: string | null;
};

export type WhatsAppMessage = {
  key: string;
  category: "UTILITY" | "MARKETING";
  custom: boolean;
  used_in: string[];
  variables: { name: string; example: string }[];
  /** The version customers get now; null = none is approved, so the message is skipped. */
  sending_version: number | null;
  versions: WhatsAppVersion[];
};

const M = "admin/crm/whatsapp/messages";

export const whatsappKeys = { messages: ["crm", "whatsapp", "messages"] as const };

export const whatsapp = {
  messages: (refresh = false) => apiGet<{ provider_error: string | null; messages: WhatsAppMessage[] }>(M, { query: { refresh } }),
  save: (key: string, text: string) => apiPost<WhatsAppMessage>(`${M}/{key}/versions`, { path: { key }, body: { text } }),
  restore: (key: string, version: number) => apiPost<WhatsAppMessage>(`${M}/{key}/versions/{version}/restore`, { path: { key, version } }),
};

/** The backend explains problems in English; these are the ones staff can meet. */
const PROBLEMS: [RegExp, string][] = [
  [/^\{(.+)\} cannot be used/, "المتغير {$1} غير متاح في هذه الرسالة."],
  [/starts or ends/, "لا يمكن أن تبدأ الرسالة أو تنتهي بمتغير. أضف كلمة قبله أو بعده."],
  [/placeholders/, "اكتب المتغيرات بأسمائها من الأزرار، لا بأرقام مثل {{1}}."],
  [/1–1024/, "النص من 1 إلى 1024 حرفًا."],
  [/booking/i, "روابط الحجز الذاتي لم تعد مستخدمة. اطلب من العميل الرد بالوقت المناسب."],
  [/same as the latest/, "النص مطابق لآخر نسخة."],
  [/same time/, "حفظ شخص آخر هذه الرسالة الآن. أغلق النافذة وافتحها من جديد."],
];

/** Why a text was refused, one sentence each. */
export function whatsappProblems(error: unknown, t: (ar: string, en?: string) => string): string[] {
  if (!error) return [];
  const detail = error instanceof ApiError ? (error.details.detail as { problems?: string[]; message?: string } | undefined) : undefined;
  const raw = detail?.problems ?? [detail?.message ?? (error instanceof Error ? error.message : String(error))];
  return raw.map((en) => {
    const known = PROBLEMS.find(([pattern]) => pattern.test(en));
    return known ? t(known[1].replace("$1", en.match(known[0])?.[1] ?? ""), en) : en;
  });
}
