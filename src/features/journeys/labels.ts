import type { BadgeDef } from "@/components/ui/kit";
import { stageLabel } from "@/features/crm/labels";
import type { JourneySummary } from "@/lib/api/journeys";

type Text = { ar: string; en: string };
type Lang = "ar" | "en";

/** Why a customer left a journey, for the runs list. */
const REASONS: Record<string, Text> = {
  replied_whatsapp: { ar: "رد على واتساب", en: "Replied on WhatsApp" },
  replied_marked: { ar: "علّم المندوب أنه رد", en: "The rep marked a reply" },
  unsubscribed: { ar: "ألغى الاشتراك", en: "Unsubscribed" },
  booked: { ar: "حُدد له موعد", en: "A meeting was set" },
  meeting_booked: { ar: "حُدد له موعد", en: "A meeting was set" },
  rebooked: { ar: "حُدد موعد جديد", en: "A new meeting was set" },
  converted: { ar: "تحوّل إلى صفقة", en: "Became a deal" },
  left_missed: { ar: "لم يعد في «فات الموعد»", en: "No longer marked as missed" },
  missed: { ar: "لم يحضر", en: "Missed the meeting" },
  postponed: { ar: "تأجّل الموعد", en: "The meeting was postponed" },
  meeting_changed: { ar: "تغيّر الموعد", en: "The meeting changed" },
  status_changed: { ar: "غيّر المندوب الحالة", en: "The rep changed the status" },
  journey_off: { ar: "أُوقفت الرحلة", en: "The journey was turned off" },
  crm_disabled: { ar: "الأتمتة متوقفة", en: "Automations are off" },
  lead_deleted: { ar: "حُذف العميل", en: "The lead was deleted" },
  deal_deleted: { ar: "حُذفت الصفقة", en: "The deal was deleted" },
};

export function runReason(detail: string | null, lang: Lang): string {
  if (!detail) return "—";
  if (REASONS[detail]) return REASONS[detail][lang];
  const [kind, stage] = detail.split(":");
  if (stage && (kind === "stage" || kind === "deal")) return (lang === "ar" ? "انتقل إلى: " : "Moved to: ") + stageLabel(stage, lang);
  return detail;
}

export function journeyBadge(j: JourneySummary): BadgeDef {
  if (!j.enabled) return { label: { ar: "متوقفة", en: "Off" }, tone: "warning" };
  return { label: { ar: "تعمل", en: "On" }, tone: "success" };
}

export function journeyVersionText(j: JourneySummary, t: (ar: string, en?: string) => string): string {
  return j.customized ? t(`معدّلة (الإصدار ${j.published_version})`, `Edited (version ${j.published_version})`) : t("الأصلية", "Original");
}
