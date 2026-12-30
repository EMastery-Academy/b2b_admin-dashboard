/**
 * Plain-language names for CRM / marketing tags and segment codes.
 *
 * Tags are "<group>:<value>" (time:month, sector:retail, evt:demo_requested) or "SA-<step>"
 * (journey funnel). The vocabulary mirrors b2b_backend marketing/domain/segmentation.py and the
 * segmentation spec (docs/segmntations.md). Unknown tags fall back to the raw code, so a new tag
 * never disappears from the screen; the raw code is always kept for hover/export.
 */
type L = { ar: string; en: string };
type Lang = "ar" | "en";

export const TAG_GROUPS: Record<string, L> = {
  funnel: { ar: "مرحلة الرحلة", en: "Journey step" },
  time: { ar: "موعد البدء", en: "Start timeline" },
  plan: { ar: "الباقة", en: "Package" },
  role: { ar: "المسمى", en: "Role" },
  sector: { ar: "القطاع", en: "Sector" },
  pain: { ar: "التحدي", en: "Challenge" },
  src: { ar: "القناة", en: "Channel" },
  geo: { ar: "الموقع", en: "Location" },
  stage: { ar: "مرحلة التسويق", en: "Marketing stage" },
  committee: { ar: "صاحب القرار", en: "Decision maker" },
  email: { ar: "البريد", en: "Email" },
  evt: { ar: "حدث", en: "Event" },
  beh: { ar: "سلوك في الصفحة", en: "Page behaviour" },
  form: { ar: "النموذج", en: "Form" },
  assessment: { ar: "التقييم", en: "Assessment" },
  "assessment-level": { ar: "مستوى التقييم", en: "Assessment level" },
  invite: { ar: "دعوة", en: "Invite" },
  flag: { ar: "تنبيه", en: "Flag" },
  route: { ar: "الحرارة", en: "Heat" },
  seg: { ar: "الشريحة", en: "Segment" },
  segment: { ar: "الشريحة", en: "Segment" },
  other: { ar: "أخرى", en: "Other" },
};

const VALUES: Record<string, Record<string, L>> = {
  funnel: {
    "SA-Registered": { ar: "سجّل في الصفحة", en: "Registered" },
    "SA-Booked": { ar: "حجز جلسة", en: "Booked a session" },
    "SA-Attended": { ar: "حضر الجلسة", en: "Attended the session" },
    "SA-Quote": { ar: "استلم عرض سعر", en: "Received a quote" },
    "SA-Won": { ar: "أصبح عميلًا", en: "Became a customer" },
    "SA-NoBooking": { ar: "سجّل ولم يحجز", en: "Registered, no booking" },
    "SA-NoShow": { ar: "لم يحضر الجلسة", en: "Missed the session" },
    "SA-Nurture": { ar: "في برنامج الرعاية", en: "In nurture" },
    "SA-Unsubscribed": { ar: "ألغى الاشتراك في الرسائل", en: "Unsubscribed" },
  },
  time: {
    month: { ar: "يريد البدء خلال شهر (ساخن)", en: "Wants to start within a month (hot)" },
    "3months": { ar: "يريد البدء خلال 3 أشهر (دافئ)", en: "Wants to start within 3 months (warm)" },
    exploring: { ar: "يستكشف فقط (بارد)", en: "Just exploring (cold)" },
  },
  plan: {
    start: { ar: "باقة انطلاق (10–49 موظفًا)", en: "Start package (10–49 staff)" },
    growth: { ar: "باقة نمو (50–99 موظفًا)", en: "Growth package (50–99 staff)" },
    lead: { ar: "باقة ريادة (100+ موظف)", en: "Lead package (100+ staff)" },
  },
  role: {
    gm: { ar: "مدير عام", en: "General manager" },
    sales_mgr: { ar: "مدير مبيعات", en: "Sales manager" },
    hr: { ar: "موارد بشرية", en: "HR" },
    dm: { ar: "صاحب القرار", en: "Decision maker" },
  },
  sector: {
    real_estate: { ar: "العقار", en: "Real estate" },
    insurance: { ar: "التأمين", en: "Insurance" },
    finance: { ar: "البنوك والتمويل", en: "Banking & finance" },
    retail: { ar: "التجزئة والتجارة", en: "Retail & trade" },
    health: { ar: "الصحة والأدوية", en: "Health & pharma" },
    automotive: { ar: "السيارات", en: "Automotive" },
    telecom_tech: { ar: "الاتصالات والتقنية", en: "Telecom & tech" },
    hospitality: { ar: "الضيافة والمطاعم", en: "Hospitality" },
    industry: { ar: "الصناعة والمقاولات", en: "Industry & contracting" },
    education: { ar: "التعليم والتدريب", en: "Education & training" },
    other: { ar: "قطاع آخر", en: "Other sector" },
  },
  pain: {
    price_discount: { ar: "الخصم أداة الإغلاق الوحيدة", en: "Discount is the only closing tool" },
    followup: { ar: "العميل لا يعود بعد «خلني أفكر»", en: "Prospects go quiet after “let me think”" },
    no_method: { ar: "كل موظف يبيع بطريقته", en: "No shared sales method" },
    onboarding: { ar: "تأهيل موظف المبيعات الجديد", en: "Onboarding new sales staff" },
    cs_knowledge: { ar: "الفريق يبحث عن الإجابة", en: "Team lacks product answers" },
    cs_standards: { ar: "كل موظف خدمة يرد بأسلوبه", en: "No customer-service standard" },
    complaints: { ar: "الشكوى تُغلق ثم تعود", en: "Complaints keep coming back" },
    turnover: { ar: "دوران الموظفين", en: "Staff turnover" },
    leadership: { ar: "القيادة وتحفيز الفريق", en: "Leadership & motivation" },
  },
  src: {
    meta_ads: { ar: "إعلانات Meta", en: "Meta ads" },
    google_ads: { ar: "إعلانات Google", en: "Google Ads" },
    tiktok_ads: { ar: "إعلانات TikTok", en: "TikTok ads" },
    snap_ads: { ar: "إعلانات Snapchat", en: "Snapchat ads" },
    linkedin_ads: { ar: "إعلانات LinkedIn", en: "LinkedIn ads" },
    x_ads: { ar: "إعلانات X", en: "X ads" },
    bing_ads: { ar: "إعلانات Microsoft", en: "Microsoft Ads" },
    paid_other: { ar: "إعلان مدفوع (أخرى)", en: "Other paid ad" },
    social: { ar: "شبكات اجتماعية (مجاني)", en: "Organic social" },
    organic: { ar: "بحث عضوي", en: "Organic search" },
    email: { ar: "بريد", en: "Email" },
    whatsapp: { ar: "واتساب", en: "WhatsApp" },
    sms: { ar: "رسائل SMS", en: "SMS" },
    website: { ar: "موقع ماستري الرئيسي", en: "Mastery main site" },
    referral: { ar: "إحالة من موقع آخر", en: "Referral site" },
    campaign: { ar: "حملة (UTM)", en: "Campaign (UTM)" },
    direct: { ar: "زيارة مباشرة", en: "Direct visit" },
    unknown: { ar: "غير معروف (أُنشئ في Bitrix)", en: "Unknown (created in Bitrix)" },
  },
  geo: {
    sa: { ar: "السعودية", en: "Saudi Arabia" },
    gcc: { ar: "الخليج (خارج السعودية)", en: "GCC (outside KSA)" },
    other: { ar: "خارج الخليج", en: "Outside the GCC" },
  },
  stage: {
    known: { ar: "زائر معروف", en: "Known visitor" },
    lead: { ar: "عميل محتمل", en: "Lead" },
    mql: { ar: "مؤهل تسويقيًا (ساخن + صاحب قرار)", en: "Marketing-qualified" },
    sql: { ar: "مؤهل للبيع (حجز جلسة)", en: "Sales-qualified (booked)" },
    opportunity: { ar: "فرصة بيع (صفقة مفتوحة)", en: "Opportunity (open deal)" },
    customer: { ar: "عميل", en: "Customer" },
    junk: { ar: "غير مناسب", en: "Not a fit" },
  },
  committee: {
    missing_dm: { ar: "صاحب القرار غير مشارك", en: "Decision maker not involved" },
    invited_dm: { ar: "دعا صاحب القرار للجلسة", en: "Invited the decision maker" },
  },
  email: {
    personal: { ar: "بريد شخصي (ليس بريد شركة)", en: "Personal email (not a company domain)" },
    lead_followup: { ar: "أُرسلت متابعة العميل", en: "Lead follow-up sent" },
    meeting_reminder: { ar: "أُرسل تذكير الجلسة", en: "Session reminder sent" },
    proposal_followup: { ar: "أُرسلت متابعة العرض", en: "Proposal follow-up sent" },
    objection_content: { ar: "أُرسل محتوى الاعتراضات", en: "Objection content sent" },
    hesitant_offer: { ar: "أُرسل عرض المتردد", en: "Hesitant offer sent" },
    hesitant_case_study: { ar: "أُرسلت قصة نجاح للمتردد", en: "Case study sent" },
    hesitant_free_product: { ar: "أُرسلت تجربة مجانية للمتردد", en: "Free product sent" },
    lost_recontact: { ar: "أُعيد التواصل بعد الخسارة", en: "Re-contact after loss" },
    review_request: { ar: "طُلب تقييم", en: "Review requested" },
  },
  evt: {
    lead_created: { ar: "سجّل بياناته", en: "Signed up" },
    demo_requested: { ar: "حجز جلسة", en: "Booked a session" },
    demo_attended: { ar: "حضر الجلسة", en: "Attended the session" },
    demo_noshow: { ar: "لم يحضر الجلسة", en: "Missed the session" },
    nurture_started: { ar: "بدأ برنامج الرعاية", en: "Nurture started" },
    proposal_sent: { ar: "أُرسل له عرض سعر", en: "Proposal sent" },
    deal_won: { ar: "ربحنا الصفقة", en: "Deal won" },
    deal_lost: { ar: "خسرنا الصفقة", en: "Deal lost" },
    visitor_known: { ar: "زائر ترك بريده", en: "Visitor left their email" },
    dm_invited: { ar: "دُعي كصاحب قرار", en: "Invited as decision maker" },
    dm_meeting_booked: { ar: "حُجزت جلسة صاحب القرار", en: "Decision-maker session booked" },
  },
  beh: {
    addons_click: { ar: "ضغط على الإضافات", en: "Clicked add-ons" },
    advisor_cta: { ar: "طلب المستشار", en: "Opened the advisor" },
    compare_click: { ar: "قارن الباقات", en: "Compared packages" },
    phone_click: { ar: "ضغط على رقم الهاتف", en: "Clicked the phone number" },
    story_video_watched: { ar: "شاهد فيديو قصة نجاح", en: "Watched a success-story video" },
    video_watched: { ar: "شاهد الفيديو التعريفي", en: "Watched the intro video" },
    visited_ai: { ar: "زار صفحة الذكاء الاصطناعي", en: "Visited the AI page" },
    visited_how: { ar: "زار صفحة كيف نعمل", en: "Visited how-it-works" },
    visited_paths: { ar: "زار صفحة المسارات", en: "Visited the paths page" },
    visited_pricing: { ar: "زار صفحة الأسعار", en: "Visited pricing" },
    returned_pricing: { ar: "عاد لصفحة الأسعار", en: "Came back to pricing" },
    faq_qiwa: { ar: "قرأ سؤال «قوى»", en: "Read the Qiwa FAQ" },
    pricing_click_start: { ar: "ضغط على باقة انطلاق", en: "Clicked the Start package" },
    pricing_click_growth: { ar: "ضغط على باقة نمو", en: "Clicked the Growth package" },
    pricing_click_lead: { ar: "ضغط على باقة ريادة", en: "Clicked the Lead package" },
  },
  form: {
    booking: { ar: "نموذج حجز الجلسة", en: "Session booking form" },
    "integrated-marketing": { ar: "نموذج التسويق المتكامل", en: "Integrated-marketing form" },
    "team-training-48h": { ar: "نموذج تدريب الفريق خلال 48 ساعة", en: "48-hour team-training form" },
  },
  invite: { dm: { ar: "مدعو كصاحب قرار", en: "Invited decision maker" } },
  flag: { duplicate: { ar: "سجل مكرر محتمل", en: "Possible duplicate" } },
  route: {
    hot: { ar: "ساخن", en: "Hot" },
    warm: { ar: "دافئ", en: "Warm" },
    exploring: { ar: "مستكشف", en: "Exploring" },
    cold: { ar: "بارد", en: "Cold" },
  },
};

/** Segment codes (docs/segmntations.md section 6): name + what the team does with them. */
export const SEGMENTS: Record<string, { name: L; action: L }> = {
  S01: { name: { ar: "ساخن + صاحب قرار", en: "Hot + decision maker" }, action: { ar: "اتصال في نفس ساعات العمل + بريد تأكيد", en: "Call within business hours + confirmation email" } },
  S02: { name: { ar: "ساخن + مؤثر", en: "Hot + influencer" }, action: { ar: "اتصال سريع + محتوى يقنع الإدارة", en: "Quick call + content to convince management" } },
  S03: { name: { ar: "دافئ", en: "Warm" }, action: { ar: "اتصال خلال يومين + رعاية 6 أسابيع", en: "Call within 2 days + 6-week nurture" } },
  S04: { name: { ar: "مستكشف", en: "Explorer" }, action: { ar: "رعاية تعليمية 8 أسابيع", en: "8-week educational nurture" } },
  S05: { name: { ar: "ريادة (100+)", en: "Lead package (100+)" }, action: { ar: "مستشار أول + عرض تكامل مخصص", en: "Senior advisor + tailored integration demo" } },
  S06: { name: { ar: "نمو + موارد بشرية / «قوى»", en: "Growth + HR / Qiwa" }, action: { ar: "رسالة الإفصاح في «قوى»", en: "Qiwa disclosure message" } },
  S07: { name: { ar: "انطلاق", en: "Start package" }, action: { ar: "إبراز سهولة البدء والمكتبة", en: "Highlight easy start and library" } },
  S08: { name: { ar: "حسب القطاع", en: "By sector" }, action: { ar: "قصة القطاع في الرسالة الثانية", en: "Sector story in message 2" } },
  S09: { name: { ar: "حسب التحدي", en: "By challenge" }, action: { ar: "موضوع الرسالة الأولى + أجندة الجلسة", en: "Message 1 topic + session agenda" } },
  S10: { name: { ar: "المدعوّون (أصحاب قرار)", en: "Invited decision makers" }, action: { ar: "بريد دعوة باسم الداعي", en: "Personal invite email" } },
  S11: { name: { ar: "لجنة ناقصة", en: "Committee missing a decider" }, action: { ar: "اطلب دعوة صاحب القرار للجلسة", en: "Ask to invite the decision maker" } },
  S12: { name: { ar: "خارج السعودية", en: "Outside KSA" }, action: { ar: "تأكيد إمكانية الخدمة", en: "Confirm we can serve them" } },
  S13: { name: { ar: "بريد شخصي", en: "Personal email" }, action: { ar: "تحقق من الشركة قبل الجلسة", en: "Verify the company before the session" } },
  S14: { name: { ar: "عاد للباقات ولم يحجز", en: "Back on pricing, not booked" }, action: { ar: "تنبيه المستشار + بريد «أي باقة تناسبك؟»", en: "Alert the advisor + “which package?” email" } },
  S15: { name: { ar: "لم يحضر الجلسة", en: "Missed the session" }, action: { ar: "إعادة جدولة خلال 48 ساعة", en: "Reschedule within 48 h" } },
  S16: { name: { ar: "عملاء ريادة (إحالة)", en: "Lead customers (referral)" }, action: { ar: "تذكير بميزة «دعوة شركة صديقة»", en: "Remind them of “invite a friend company”" } },
  S17: { name: { ar: "جماهير إعلانية", en: "Ad audiences" }, action: { ar: "مزامنة مع Meta Custom Audiences", en: "Sync to Meta custom audiences" } },
};

export type DescribedTag = {
  /** Raw code, e.g. "time:month". */
  tag: string;
  /** Group key ("time", "funnel", ...). */
  group: string;
  /** Readable group name. */
  groupLabel: string;
  /** Readable value, e.g. "يريد البدء خلال شهر (ساخن)". */
  label: string;
  /** False when the value is not in the dictionary (label is then the raw value). */
  known: boolean;
};

function humanize(value: string): string {
  return value.replace(/[_-]+/g, " ").trim();
}

export function describeTag(tag: string, lang: Lang): DescribedTag {
  const raw = String(tag ?? "").trim();
  if (/^SA-/i.test(raw)) {
    const value = VALUES.funnel[raw];
    return { tag: raw, group: "funnel", groupLabel: TAG_GROUPS.funnel[lang], label: value?.[lang] ?? raw, known: Boolean(value) };
  }
  if (/^S\d{2}$/.test(raw)) {
    const seg = SEGMENTS[raw];
    return { tag: raw, group: "segment", groupLabel: TAG_GROUPS.segment[lang], label: seg ? seg.name[lang] : raw, known: Boolean(seg) };
  }
  const at = raw.indexOf(":");
  if (at <= 0) return { tag: raw, group: "other", groupLabel: TAG_GROUPS.other[lang], label: humanize(raw), known: false };
  const group = raw.slice(0, at);
  const value = raw.slice(at + 1);
  const groupLabel = TAG_GROUPS[group]?.[lang] ?? group;
  if (group === "seg" && SEGMENTS[value.toUpperCase()]) {
    return { tag: raw, group, groupLabel, label: SEGMENTS[value.toUpperCase()].name[lang], known: true };
  }
  if (group === "beh" && value.startsWith("pricing_click_") && !VALUES.beh[value]) {
    const plan = VALUES.plan[value.slice("pricing_click_".length)];
    if (plan) return { tag: raw, group, groupLabel, label: lang === "ar" ? `ضغط على ${plan.ar}` : `Clicked ${plan.en}`, known: true };
  }
  const known = VALUES[group]?.[value];
  return { tag: raw, group, groupLabel, label: known?.[lang] ?? humanize(value), known: Boolean(known) };
}

/** "Group: value" in one line (exports, selects). */
export function tagText(tag: string, lang: Lang, withGroup = true): string {
  const d = describeTag(tag, lang);
  if (!withGroup || d.group === "other") return d.label;
  return `${d.groupLabel}: ${d.label}`;
}

export function segmentText(code: string, lang: Lang): string {
  const seg = SEGMENTS[code];
  return seg ? `${code} · ${seg.name[lang]}` : code;
}

/** Values of a tag group, for filter selects (only known dictionary entries). */
export function groupOptions(group: string, lang: Lang): { value: string; label: string }[] {
  return Object.entries(VALUES[group] ?? {}).map(([value, label]) => ({ value: `${group}:${value}`, label: label[lang] }));
}

/** Marketing signals (intent points) as plain words; behaviour signals reuse the beh: names. */
const SIGNALS: Record<string, L> = {
  email_click: { ar: "ضغط رابطًا في بريد", en: "Clicked an email link" },
  demo_requested: { ar: "حجز جلسة", en: "Booked a session" },
  mql: { ar: "أصبح مؤهلًا تسويقيًا", en: "Became marketing-qualified" },
  offer_viewed: { ar: "فتح صفحة عرض السعر", en: "Opened the offer page" },
  high_intent: { ar: "اهتمام عالٍ", en: "High intent" },
  pricing_return: { ar: "عاد لصفحة الأسعار", en: "Came back to pricing" },
  proposal_inactive: { ar: "لم يتفاعل مع العرض", en: "No activity on the proposal" },
  reengaged: { ar: "عاد للتفاعل", en: "Re-engaged" },
  onboarding_handover: { ar: "تسليم للتهيئة", en: "Handed over to onboarding" },
  page_scored: { ar: "زار صفحة مهمة", en: "Visited a key page" },
};

export function signalLabel(signal: string, lang: Lang): string {
  if (signal === "other") return lang === "ar" ? "أخرى" : "Other";
  return SIGNALS[signal]?.[lang] ?? VALUES.beh[signal]?.[lang] ?? humanize(signal);
}
