import type { Block, EmailDoc, EmailKind, EmailSource, EmailState } from "@/lib/api/emails";

/**
 * The studio's block catalogue: one entry per block type the backend accepts
 * (`domain/email_documents.py::_block`). Field kinds drive the generic block form; defaults are
 * valid documents so a new block saves straight away. Keep in step with the backend validator.
 */

type L = { ar: string; en: string };

export type FieldKind = "text" | "textarea" | "url" | "lines" | "choice" | "int" | "pairs" | "url_pairs" | "icon_items" | "bar_items" | "slot";

export type FieldSpec = {
  key: string;
  label: L;
  kind: FieldKind;
  required?: boolean;
  hint?: L;
  options?: [string, L][];
  min?: number;
  max?: number;
};

export type BlockSpec = { type: string; label: L; icon: string; hint?: L; fields: FieldSpec[]; make: () => Block };

const f = (key: string, ar: string, en: string, kind: FieldKind, extra: Partial<FieldSpec> = {}): FieldSpec => ({ key, label: { ar, en }, kind, ...extra });

const TONES: [string, L][] = [["body", { ar: "عادي", en: "Body" }], ["muted", { ar: "باهت", en: "Muted" }]];
const BUTTON_STYLES: [string, L][] = [["coral", { ar: "لون العلامة", en: "Accent" }], ["black", { ar: "أسود", en: "Black" }]];

export const BLOCKS: BlockSpec[] = [
  {
    type: "salutation", label: { ar: "تحية", en: "Greeting" }, icon: "user",
    hint: { ar: "«هلا {name}،»", en: "\"هلا {name}،\" (Hi {name},)" },
    fields: [f("name", "الاسم", "Name", "text", { hint: { ar: "اتركه فارغًا لاسم العميل", en: "Empty = the customer's name" } })],
    make: () => ({ type: "salutation" }),
  },
  {
    type: "text", label: { ar: "نص", en: "Text" }, icon: "file",
    fields: [f("lines", "الفقرات", "Paragraphs", "lines", { required: true }), f("tone", "النبرة", "Tone", "choice", { options: TONES })],
    make: () => ({ type: "text", lines: ["نص جديد"], tone: "body" }),
  },
  {
    type: "button", label: { ar: "زر", en: "Button" }, icon: "link",
    hint: { ar: "يختفي الزر إذا كان رابطه فارغًا", en: "Hidden when its link tag is empty" },
    fields: [
      f("label", "النص", "Label", "text", { required: true }),
      f("url", "الرابط", "Link", "url", { required: true }),
      f("style", "اللون", "Style", "choice", { options: BUTTON_STYLES }),
    ],
    make: () => ({ type: "button", label: "أرسلوا الوقت المناسب لكم", url: "{reply_url}", style: "coral" }),
  },
  {
    type: "signature", label: { ar: "توقيع", en: "Signature" }, icon: "edit",
    fields: [f("lines", "السطور", "Lines", "lines", { required: true })],
    make: () => ({ type: "signature", lines: ["مع التحية،", "{rep_name}"] }),
  },
  { type: "rule", label: { ar: "فاصل", en: "Divider" }, icon: "menu", fields: [], make: () => ({ type: "rule" }) },
  {
    type: "progress", label: { ar: "مراحل التقدم", en: "Progress" }, icon: "layers",
    fields: [f("steps", "المراحل", "Steps", "lines", { required: true }), f("active", "المرحلة الحالية", "Current step", "int", { min: 1, max: 30 })],
    make: () => ({ type: "progress", steps: ["التسجيل", "الجلسة", "العرض"], active: 1 }),
  },
  {
    type: "meeting_card", label: { ar: "بطاقة الموعد", en: "Meeting card" }, icon: "calendar",
    fields: [
      f("chip", "الشارة", "Chip", "text"),
      f("date", "التاريخ", "Date", "text", { required: true }),
      f("time", "الوقت", "Time", "text"),
      f("duration", "المدة", "Duration", "text"),
      f("expert", "الخبير", "Expert", "text"),
      f("join_url", "رابط الانضمام", "Join link", "url"),
    ],
    make: () => ({ type: "meeting_card", chip: "موعدكم", date: "{meeting_date}", time: "{meeting_time}", duration: "45 دقيقة", expert: "{rep_name}", join_url: "{meeting_link}" }),
  },
  {
    type: "links", label: { ar: "روابط", en: "Links" }, icon: "link",
    hint: { ar: "يختفي الرابط إذا كان وسمه فارغًا", en: "A link whose tag is empty is dropped" },
    fields: [f("items", "الروابط", "Links", "url_pairs", { required: true })],
    make: () => ({ type: "links", items: [["أرسلوا الوقت المناسب لكم", "{reply_url}"]] }),
  },
  {
    type: "numbered", label: { ar: "قائمة مرقّمة", en: "Numbered list" }, icon: "list",
    fields: [f("title", "العنوان", "Title", "text"), f("items", "العناصر", "Items", "lines", { required: true })],
    make: () => ({ type: "numbered", items: ["العنصر الأول", "العنصر الثاني"] }),
  },
  {
    type: "icon_list", label: { ar: "قائمة بأيقونات", en: "Icon list" }, icon: "grid",
    fields: [f("title", "العنوان", "Title", "text"), f("items", "العناصر", "Items", "icon_items", { required: true })],
    make: () => ({ type: "icon_list", items: [["العنصر الأول", ""]] }),
  },
  {
    type: "dark_steps", label: { ar: "خطوات داكنة", en: "Dark steps" }, icon: "layers",
    fields: [f("title", "العنوان", "Title", "text"), f("items", "الخطوات", "Steps", "icon_items", { required: true })],
    make: () => ({ type: "dark_steps", title: "الخطوات القادمة", items: [["الخطوة الأولى", ""]] }),
  },
  {
    type: "timeline", label: { ar: "الآن ← التالي", en: "Now → next" }, icon: "clock",
    fields: [
      f("now_label", "عنوان الآن", "Now label", "text", { required: true }),
      f("now_text", "نص الآن", "Now text", "text", { required: true }),
      f("next_label", "عنوان التالي", "Next label", "text", { required: true }),
      f("next_text", "نص التالي", "Next text", "text", { required: true }),
      f("next_note", "ملاحظة", "Note", "text"),
    ],
    make: () => ({ type: "timeline", now_label: "الآن", now_text: "استلمنا طلبكم", next_label: "التالي", next_text: "يتواصل معكم الخبير" }),
  },
  {
    type: "quote", label: { ar: "اقتباس", en: "Quote" }, icon: "message",
    fields: [f("text", "النص", "Text", "textarea", { required: true }), f("highlight", "الجزء المميّز", "Highlight", "text", { hint: { ar: "جزء من النص يظهر بلون العلامة", en: "Part of the text shown in the accent colour" } })],
    make: () => ({ type: "quote", text: "اقتباس", highlight: "" }),
  },
  {
    type: "info", label: { ar: "جدول معلومات", en: "Info table" }, icon: "info",
    fields: [f("items", "الصفوف", "Rows", "pairs", { required: true })],
    make: () => ({ type: "info", items: [["الشركة", "{company}"]] }),
  },
  {
    type: "meta", label: { ar: "تفاصيل مختصرة", en: "Meta rows" }, icon: "clipboard",
    fields: [f("items", "الصفوف", "Rows", "pairs", { required: true })],
    make: () => ({ type: "meta", items: [["الموعد", "{meeting_when}"]] }),
  },
  {
    type: "bar_chart", label: { ar: "مخطط أعمدة", en: "Bar chart" }, icon: "chart",
    hint: { ar: "جدول HTML يظهر في كل برامج البريد", en: "An HTML table chart: renders in every mail client" },
    fields: [
      f("title", "العنوان", "Title", "text"),
      f("subtitle", "العنوان الفرعي", "Subtitle", "text"),
      f("items", "الأعمدة", "Bars", "bar_items", { required: true }),
      f("note", "ملاحظة", "Note", "text"),
    ],
    make: () => ({ type: "bar_chart", title: "المؤشر", items: [{ label: "الآن", display: "18%", pct: 60, tone: "ink" }, { label: "الهدف", display: "25%", pct: 83, tone: "accent" }] }),
  },
  {
    type: "offer_chart", label: { ar: "مخطط عرض السعر", en: "Offer quote chart" }, icon: "receipt",
    hint: { ar: "عرض الشركة من صفحة العرض، يُرسم عند الإرسال ويختفي بدونه", en: "The company's quote from its offer page; drawn at send time, hidden without one" },
    fields: [], make: () => ({ type: "offer_chart" }),
  },
  {
    type: "video", label: { ar: "فيديو", en: "Video" }, icon: "video",
    hint: { ar: "خانة من CRM_VIDEO_LINKS أو رابط يوتيوب", en: "A CRM_VIDEO_LINKS slot or a YouTube URL" },
    fields: [f("slot", "الخانة", "Slot", "slot"), f("url", "رابط يوتيوب", "YouTube URL", "url"), f("label", "النص", "Label", "text")],
    make: () => ({ type: "video", url: "https://www.youtube.com/watch?v=", label: "شاهدوا الفيديو" }),
  },
  {
    type: "image", label: { ar: "صورة", en: "Image" }, icon: "image",
    fields: [
      f("src", "رابط الصورة (https)", "Image URL (https)", "url", { required: true }),
      f("alt", "النص البديل", "Alt text", "text"),
      f("href", "رابط عند النقر", "Click link", "url"),
      f("width", "العرض (px)", "Width (px)", "int", { min: 40, max: 512 }),
    ],
    make: () => ({ type: "image", src: "https://", alt: "", width: 512 }),
  },
];

export const BLOCK_BY_TYPE: Record<string, BlockSpec> = Object.fromEntries(BLOCKS.map((b) => [b.type, b]));

export const KIND_LABELS: Record<EmailKind, L> = {
  journey: { ar: "رحلة المبيعات", en: "Sales journey" },
  nurture: { ar: "رعاية", en: "Nurture" },
  marketing: { ar: "أتمتة تسويق", en: "Marketing automation" },
  internal: { ar: "داخلي", en: "Internal" },
};

export const STATE_BADGES: Record<EmailState, { label: L; tone: "success" | "warning" | "info" | "neutral" }> = {
  code: { label: { ar: "من الكود", en: "Code" }, tone: "neutral" },
  draft: { label: { ar: "مسودة", en: "Draft" }, tone: "info" },
  published: { label: { ar: "منشور", en: "Published" }, tone: "success" },
  changed: { label: { ar: "منشور + تعديلات", en: "Published + changes" }, tone: "warning" },
};

export const SOURCE_LABELS: Record<EmailSource, L> = {
  code: { ar: "قالب الكود", en: "Code builder" },
  copy: { ar: "نص التسويق", en: "Marketing copy" },
  studio: { ar: "الاستوديو", en: "Studio" },
};

/** Groups whose keys are free (`{links.offer}`, `{extra.x}`, `{webinar.title}`). */
export const OPEN_GROUPS = ["links", "extra", "webinar"] as const;

export function blankDoc(): EmailDoc {
  return { schema_version: 1, meta: { subject: "" }, theme: { header: "logo" }, blocks: [{ type: "salutation" }, { type: "text", lines: ["نص جديد"], tone: "body" }] };
}

/** Errors from the backend validator (`blocks[3].url: ...`) grouped by block index; `-1` = meta/theme. */
export function errorsByBlock(errors: string[]): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const e of errors) {
    const m = /^blocks\[(\d+)\]/.exec(e);
    const i = m ? Number(m[1]) : -1;
    out.set(i, [...(out.get(i) ?? []), e]);
  }
  return out;
}
