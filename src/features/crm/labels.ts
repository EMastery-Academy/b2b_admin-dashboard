import type { BadgeDef } from "@/components/ui/kit";

type L = { ar: string; en: string };

/** Canonical lead + deal stages (domain/models.py), in journey order. */
export const LEAD_STAGES: [string, L][] = [
  ["new", { ar: "جديد", en: "New" }],
  ["contact_attempt", { ar: "محاولة تواصل", en: "Contact attempt" }],
  ["contacted", { ar: "تم التواصل", en: "Contacted" }],
  ["meeting", { ar: "اجتماع محجوز", en: "Meeting booked" }],
  ["meeting_reschedule", { ar: "اجتماع مؤجل", en: "Meeting postponed" }],
  ["attended", { ar: "حضر الاجتماع", en: "Attended" }],
  ["qualified", { ar: "مؤهل", en: "Qualified" }],
  ["converted", { ar: "تحول لصفقة", en: "Converted" }],
  ["no_answer", { ar: "لم يرد", en: "No answer" }],
  ["nurture", { ar: "رعاية", en: "Nurture" }],
  ["junk", { ar: "غير مناسب", en: "Junk" }],
];

export const DEAL_STAGES: [string, L][] = [
  ["new", { ar: "جديدة", en: "New" }],
  ["meeting", { ar: "اجتماع", en: "Meeting" }],
  ["meeting_held", { ar: "تم الاجتماع", en: "Meeting held" }],
  ["proposal", { ar: "عرض سعر", en: "Proposal" }],
  ["hesitant", { ar: "متردد", en: "Hesitant" }],
  ["negotiation", { ar: "تفاوض", en: "Negotiation" }],
  ["won", { ar: "رابحة", en: "Won" }],
  ["lost", { ar: "خاسرة", en: "Lost" }],
];

const STAGE_LABELS = new Map<string, L>([...DEAL_STAGES, ...LEAD_STAGES]);

export function sourceLabel(source: string | null | undefined, lang: "ar" | "en"): string {
  if (!source || source === "(none)") return lang === "ar" ? "غير محدد" : "Not set";
  if (source === "other") return lang === "ar" ? "أخرى" : "Other";
  return LEAD_SOURCES.find(([v]) => v === source)?.[1][lang] ?? source;
}

export function stageLabel(stage: string | null | undefined, lang: "ar" | "en"): string {
  if (!stage || stage === "(none)") return lang === "ar" ? "بدون مرحلة" : "No stage";
  return STAGE_LABELS.get(stage)?.[lang] ?? stage;
}

export const LEAD_SOURCES: [string, L][] = [
  ["booking_form", { ar: "نموذج الحجز", en: "Booking form" }],
  ["direct_form", { ar: "نموذج مباشر", en: "Direct form" }],
  ["fallback", { ar: "حجز احتياطي", en: "Booking fallback" }],
  ["bitrix", { ar: "Bitrix", en: "Bitrix" }],
];

export const FUNNEL_LABELS: Record<string, L> = {
  "SA-Registered": { ar: "سجّل", en: "Registered" },
  "SA-Booked": { ar: "حجز اجتماعًا", en: "Booked" },
  "SA-Attended": { ar: "حضر", en: "Attended" },
  "SA-Quote": { ar: "عرض سعر", en: "Quote" },
  "SA-Won": { ar: "ربح", en: "Won" },
  "SA-NoBooking": { ar: "لم يحجز", en: "No booking" },
  "SA-NoShow": { ar: "لم يحضر", en: "No-show" },
  "SA-Nurture": { ar: "رعاية", en: "Nurture" },
  "SA-Unsubscribed": { ar: "ألغى الاشتراك", en: "Unsubscribed" },
};

export const JOURNEY_LABELS: Record<string, L> = {
  running_lead: { ar: "رحلات عملاء قيد التشغيل", en: "Lead journeys running" },
  running_deal: { ar: "رحلات صفقات قيد التشغيل", en: "Deal journeys running" },
  failed_steps_24h: { ar: "خطوات فشلت (24 ساعة)", en: "Failed steps (24 h)" },
  lead: { ar: "رحلات العملاء", en: "Lead journeys" },
  deal: { ar: "رحلات الصفقات", en: "Deal journeys" },
  sequence: { ar: "تسلسلات", en: "Sequences" },
  nurture: { ar: "رعاية", en: "Nurture" },
  marketing: { ar: "أتمتة تسويقية", en: "Marketing automations" },
  other: { ar: "أخرى", en: "Other" },
};

export const CHANNEL_LABELS: Record<string, L> = {
  email: { ar: "بريد إلكتروني", en: "Email" },
  whatsapp: { ar: "واتساب", en: "WhatsApp" },
};

const STEP_STATUS_LABELS: Record<string, L> = {
  succeeded: { ar: "نجحت", en: "succeeded" },
  failed: { ar: "فشلت", en: "failed" },
  skipped: { ar: "تخطي", en: "skipped" },
  pending: { ar: "بانتظار", en: "pending" },
};

/** Message series keys are `channel:status` (email:skipped). */
export function messageSeriesLabel(key: string, lang: "ar" | "en"): string {
  if (key === "other") return lang === "ar" ? "أخرى" : "Other";
  const [channel, status] = key.split(":");
  const c = CHANNEL_LABELS[channel]?.[lang] ?? channel;
  return status ? `${c} · ${STEP_STATUS_LABELS[status]?.[lang] ?? status}` : c;
}

/** Workflow / step / run status → badge. Status colours are reserved for state and always carry a word. */
export function runStatusBadge(status: string | null | undefined): BadgeDef | null {
  switch (status) {
    case "running":
    case "started":
      return { label: { ar: "قيد التشغيل", en: "Running" }, tone: "info" };
    case "waiting":
    case "pending":
    case "pending_start":
    case "received":
      return { label: { ar: "بانتظار", en: "Pending" }, tone: "warning" };
    case "succeeded":
    case "completed":
    case "processed":
    case "done":
    case "sent":
      return { label: { ar: "تم", en: "Done" }, tone: "success" };
    case "failed":
    case "error":
    case "dead":
      return { label: { ar: "فشل", en: "Failed" }, tone: "danger" };
    case "skipped":
      return { label: { ar: "تم التخطي", en: "Skipped" }, tone: "neutral" };
    case "deleted":
      return { label: { ar: "حُذف من Bitrix", en: "Deleted in Bitrix" }, tone: "neutral" };
    case "cancelled":
    case "canceled":
    case "terminated":
    case "stopped":
      return { label: { ar: "أُوقف", en: "Stopped" }, tone: "neutral" };
    case "ignored":
      return { label: { ar: "تم التجاهل", en: "Ignored" }, tone: "neutral" };
    default:
      return status ? { label: { ar: status, en: status }, tone: "neutral" } : null;
  }
}

export const STATUS_FILTER = (t: (ar: string, en?: string) => string) => [
  { value: "running", label: t("قيد التشغيل", "Running") },
  { value: "pending_start", label: t("لم تبدأ", "Not started") },
  { value: "completed", label: t("مكتملة", "Completed") },
  { value: "failed", label: t("فشلت", "Failed") },
  { value: "cancelled", label: t("أُلغيت", "Cancelled") },
];

export function pct(ratio: number | null | undefined): string {
  return ratio == null ? "—" : `${Math.round(ratio * 1000) / 10}%`;
}

/** Backend deltas are ratios (0.25 = +25%); the kit Kpi wants whole percents. */
export function deltaPct(ratio: number | null | undefined): number | undefined {
  return ratio == null ? undefined : Math.round(ratio * 100);
}
