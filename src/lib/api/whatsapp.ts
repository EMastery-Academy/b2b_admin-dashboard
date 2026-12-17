import { ApiError, apiDelete, apiGet, apiPost, apiPut } from "@/lib/api/client";

/** WhatsApp message texts (`/admin/crm/whatsapp/messages`, b2b_backend only). */

export type TemplateButton = { type: "QUICK_REPLY" | "URL"; text: string; url?: string };

export type TemplateInput = {
  category: "UTILITY" | "MARKETING";
  text: string;
  header: string | null;
  footer: string | null;
  buttons: TemplateButton[];
};

type Use = { kind: "journey" | "flow" | "automatic"; key: string; name: { ar: string; en: string } };

export type WhatsAppVersion = {
  version: number; // 0 = the built-in text
  template: string;
  text: string | null;
  status: string | null; // Meta: APPROVED | PENDING | REJECTED …; null = not on the bot, or unknown
  reason: string | null;
  restored_from: number | null;
  created_by: string | null;
  created_at: string | null;
  can_delete: boolean;
  delete_blocked_by: { code: "unknown" | "not_on_bot" | "other_language" | "last_text"; uses: Use[]; message?: string } | null;
  /** What customers get once this text is deleted; null = it is not the one sent now. */
  replacement: { message: string; version: number } | null;
};

export type WhatsAppMessage = {
  key: string;
  category: "UTILITY" | "MARKETING";
  custom: boolean;
  used_in: string[];
  /** What sends it; null = could not be read, so nothing may be deleted. */
  uses: Use[] | null;
  /** Written here and never sent for review: freely editable. */
  draft: boolean;
  can_remove: boolean;
  made_in_sendpulse: boolean;
  header: string | null;
  footer: string | null;
  buttons: TemplateButton[];
  variables: { name: string; example: string }[];
  /** The version customers get now; null = none is approved, so the message is skipped. */
  sending_version: number | null;
  versions: WhatsAppVersion[];
};

export type TemplateCheck = TemplateInput & {
  key: string;
  /** A new text of an existing message: only `text` counts. */
  new_text?: boolean;
};

export type ReviewWarning = { code: "short_text" | "never_approved" | "test_wording"; message: string; parts?: string[] };

export type OtherTemplate = { template: string; language: string; status: string; category: string | null; text: string | null };

export type WhatsAppMessages = {
  provider_error: string | null;
  messages: WhatsAppMessage[];
  other_templates: OtherTemplate[];
  template_variables: { name: string; example: string }[];
};

const M = "admin/crm/whatsapp/messages";

export const whatsappKeys = { messages: ["crm", "whatsapp", "messages"] as const };

export const whatsapp = {
  messages: (refresh = false) => apiGet<WhatsAppMessages>(M, { query: { refresh } }),
  save: (key: string, text: string) => apiPost<WhatsAppMessage>(`${M}/{key}/versions`, { path: { key }, body: { text } }),
  restore: (key: string, version: number) => apiPost<WhatsAppMessage>(`${M}/{key}/versions/{version}/restore`, { path: { key, version } }),
  /** Compares a text with the approved templates and Meta's rules. Sends and saves nothing. */
  check: (body: TemplateCheck) => apiPost<{ problems: string[]; warnings: ReviewWarning[] }>(`${M}/check`, { body }),
  /** `submit_error`: the draft was saved but SendPulse refused to send it for review. */
  create: (body: TemplateInput & { key: string; submit: boolean }) => apiPost<WhatsAppMessage & { submit_error: string | null }>(M, { body }),
  updateDraft: (key: string, body: TemplateInput) => apiPut<WhatsAppMessage>(`${M}/{key}/draft`, { path: { key }, body }),
  submit: (key: string) => apiPost<WhatsAppMessage>(`${M}/{key}/submit`, { path: { key } }),
  removeVersion: (key: string, version: number) => apiDelete<WhatsAppMessage>(`${M}/{key}/versions/{version}`, { path: { key, version } }),
  removeMessage: (key: string) => apiDelete<{ key: string; deleted_templates: string[] }>(`${M}/{key}`, { path: { key } }),
};

/** The backend explains problems in English; these are the ones staff can meet. */
const PROBLEMS: [RegExp, string][] = [
  [/^\{(.+)\} cannot be used/, "المتغير {$1} غير متاح في هذه الرسالة."],
  [/starts or ends/, "لا يمكن أن تبدأ الرسالة أو تنتهي بمتغير. أضف كلمة قبله أو بعده."],
  [/placeholders/, "اكتب المتغيرات بأسمائها من الأزرار، لا بأرقام مثل {{1}}."],
  [/1–1024/, "النص من 1 إلى 1024 حرفًا."],
  [/booking/i, "روابط الحجز الذاتي لم تعد مستخدمة. اطلب من العميل الرد بالوقت المناسب."],
  [/same as the latest/, "النص مطابق لآخر نسخة."],
  [/already used/, "هذا الاسم مستخدم أو استُخدم من قبل. اختر اسمًا آخر."],
  [/built-in message/, "هذا الاسم محجوز لرسالة أساسية. اختر اسمًا آخر."],
  [/already sent for review/, "أُرسل هذا القالب للمراجعة من قبل. أغلق النافذة وعدّل نصه من القائمة."],
  [/^Meta rejects duplicates: the template (\S+)/, "النص مطابق للقالب $1 الموجود على الرقم، وMeta ترفض التكرار. غيّر النص."],
  [/^header: no formatting/, "العنوان بلا رموز تنسيق مثل * و _ و ~."],
  [/^(header|footer): variables/, "المتغيرات متاحة في نص الرسالة فقط، لا في العنوان أو التذييل."],
  [/^(header|footer):/, "العنوان والتذييل: سطر واحد حتى 60 حرفًا."],
  [/^button link/, "اكتب رابط الزر كاملًا ويبدأ بـ https://"],
  [/each button needs/, "لكل زر نص مختلف."],
  [/^button text/, "نص الزر من 1 إلى 25 حرفًا وبلا متغيرات."],
  [/^buttons:/, "حتى 10 أزرار، منها رابطان على الأكثر."],
  [/no other approved text/, "لا يزال العملاء يستلمون هذه الرسالة، ولا يوجد نص معتمد آخر يحل محلها."],
  [/^This template is used in: (.+)/, "القالب مستخدم في: $1"],
  [/another campaign/, "هذا القالب يخص حملة أخرى على الرقم نفسه."],
  [/not on the WhatsApp number/, "هذا القالب غير موجود على رقم واتساب."],
  [/another language/, "الاسم نفسه موجود بلغة أخرى، وقد تحذف Meta الاثنين."],
  [/Could not check/, "تعذّر التحقق من استخدام القالب. حاول بعد دقيقة."],
  [/deleted from WhatsApp/, "حُذف هذا النص من واتساب. احفظه كنص جديد."],
  [/same time/, "حفظ شخص آخر هذه الرسالة الآن. أغلق النافذة وافتحها من جديد."],
];

/** Why a text was refused, one sentence each. */
export function whatsappProblems(error: unknown, t: (ar: string, en?: string) => string): string[] {
  if (!error) return [];
  const detail = error instanceof ApiError ? (error.details.detail as { problems?: string[]; message?: string } | undefined) : undefined;
  return explainProblems(detail?.problems ?? [detail?.message ?? (error instanceof Error ? error.message : String(error))], t);
}

/** Backend sentences in the reader's language. */
export function explainProblems(raw: string[], t: (ar: string, en?: string) => string): string[] {
  return raw.map((en) => {
    const known = PROBLEMS.find(([pattern]) => pattern.test(en));
    return known ? t(known[1].replace("$1", en.match(known[0])?.[1] ?? ""), en) : en;
  });
}
