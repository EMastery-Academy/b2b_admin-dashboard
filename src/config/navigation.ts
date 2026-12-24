import type { IconName } from "@/components/ui/icon";
import type { Capability } from "@/lib/backend/capabilities";

export type Text = { ar: string; en: string };

export type NavItem = { href: string; title: Text; capability: Capability; phase?: number };
export type NavSection = { title: Text; items: NavItem[] };
export type NavModule = { id: string; title: Text; icon: IconName; sections: NavSection[] };

/**
 * The dashboard's map. `phase` marks pages whose backend endpoints arrive in a later phase of the
 * plan; they render a placeholder until then.
 */
export const navigation: NavModule[] = [
  {
    id: "sales",
    title: { ar: "المبيعات", en: "Sales" },
    icon: "chart",
    sections: [
      {
        title: { ar: "المتابعة", en: "Track" },
        items: [
          { href: "/overview", title: { ar: "نظرة عامة", en: "Overview" }, capability: "overview.view" },
          { href: "/pipeline", title: { ar: "مسار العملاء", en: "Pipeline" }, capability: "pipeline.view" },
          { href: "/deals", title: { ar: "الصفقات", en: "Deals" }, capability: "pipeline.view" },
          { href: "/meetings", title: { ar: "الاجتماعات", en: "Meetings" }, capability: "meetings.view" },
        ],
      },
      {
        title: { ar: "صفحات العملاء", en: "Customer pages" },
        items: [
          { href: "/pages", title: { ar: "العروض والتهيئة وتحليل الاحتياج", en: "Offers, onboarding & needs" }, capability: "pages.view" },
          { href: "/pages/template", title: { ar: "قالب نموذج الاحتياج", en: "Needs form template" }, capability: "pages.view" },
          { href: "/assessments", title: { ar: "التقييمات", en: "Assessments" }, capability: "assessments.view" },
        ],
      },
    ],
  },
  {
    id: "marketing",
    title: { ar: "التسويق", en: "Marketing" },
    icon: "megaphone",
    sections: [
      {
        title: { ar: "الجمهور", en: "Audience" },
        items: [
          { href: "/contacts", title: { ar: "جهات الاتصال والشرائح", en: "Contacts & segments" }, capability: "contacts.view" },
          { href: "/forms", title: { ar: "النماذج", en: "Forms" }, capability: "forms.view" },
        ],
      },
      {
        title: { ar: "المحتوى والأتمتة", en: "Content & automation" },
        items: [
          { href: "/emails", title: { ar: "استوديو البريد", en: "Email studio" }, capability: "emails.view" },
          { href: "/flows", title: { ar: "الأتمتة", en: "Automations" }, capability: "flows.view" },
          { href: "/runs", title: { ar: "التشغيلات", en: "Runs" }, capability: "flows.view" },
          { href: "/campaigns", title: { ar: "الحملات", en: "Campaigns" }, capability: "campaigns.send" },
        ],
      },
    ],
  },
  {
    id: "channels",
    title: { ar: "القنوات", en: "Channels" },
    icon: "message",
    sections: [
      {
        title: { ar: "الرسائل", en: "Messaging" },
        items: [
          { href: "/whatsapp", title: { ar: "واتساب", en: "WhatsApp" }, capability: "messaging.view" },
          { href: "/email-senders", title: { ar: "مرسلو البريد", en: "Email senders" }, capability: "messaging.view" },
        ],
      },
    ],
  },
  {
    id: "system",
    title: { ar: "النظام", en: "System" },
    icon: "settings",
    sections: [
      {
        title: { ar: "التكاملات", en: "Integrations" },
        items: [
          { href: "/integrations", title: { ar: "حالة التكاملات", en: "Integration status" }, capability: "integrations.view" },
          { href: "/stages", title: { ar: "مراحل CRM", en: "CRM stages" }, capability: "integrations.view" },
        ],
      },
      {
        title: { ar: "الإعدادات", en: "Settings" },
        items: [
          { href: "/settings", title: { ar: "مفاتيح التشغيل", en: "Runtime switches" }, capability: "settings.view" },
          { href: "/site", title: { ar: "صفحة الهبوط", en: "Landing site" }, capability: "site.view" },
          { href: "/team", title: { ar: "الفريق", en: "Team" }, capability: "team.manage" },
          { href: "/ai", title: { ar: "وصول الذكاء الاصطناعي", en: "AI access" }, capability: "ai.use" },
          { href: "/webhooks", title: { ar: "الويب هوكس", en: "Webhooks" }, capability: "webhooks.view" },
        ],
      },
    ],
  },
];

export type FlatNavItem = NavItem & { module: NavModule };

export function flatItems(modules: NavModule[] = navigation): FlatNavItem[] {
  return modules.flatMap((module) => module.sections.flatMap((section) => section.items.map((item) => ({ ...item, module }))));
}

/** The nav item a path belongs to: exact match first, then the longest prefix. */
export function activeItem(pathname: string): FlatNavItem | undefined {
  const items = flatItems();
  return (
    items.find((item) => item.href === pathname) ??
    items.filter((item) => pathname.startsWith(`${item.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]
  );
}
