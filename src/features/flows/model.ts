import type { Edge, Node } from "@xyflow/react";

import type { FlowCatalog, FlowEdge, FlowGraph, FlowNode, Issue, NodeKind } from "@/lib/api/flows";

import { EMAIL_NAMES } from "@/features/flows/email-names";
import { MESSAGE_NAMES } from "@/features/whatsapp/labels";

type T = (ar: string, en?: string) => string;
export type Text = { ar: string; en: string };

/** Step colours follow the step's job (brand tokens), never its position. */
export const GROUP_COLOR: Record<string, string> = {
  trigger: "var(--coral)",
  action: "var(--purple)",
  control: "var(--sky)",
  logic: "var(--teal)",
};

export const KIND_GROUP: Record<NodeKind, "trigger" | "action" | "control" | "logic"> = {
  trigger: "trigger",
  send_email: "action",
  rep_task: "action",
  add_tag: "action",
  comment: "action",
  whatsapp: "action",
  crm_move: "action",
  crm_update: "action",
  task: "action",
  move_status: "action",
  start_nurture: "action",
  wait: "control",
  wait_event: "control",
  wait_meeting: "control",
  exit: "control",
  condition: "logic",
  split: "logic",
};

export const KIND_LABEL: Record<NodeKind, Text> = {
  trigger: { ar: "البداية", en: "Trigger" },
  send_email: { ar: "إرسال بريد", en: "Send email" },
  rep_task: { ar: "مهمة للمندوب", en: "Rep task" },
  add_tag: { ar: "إضافة وسم", en: "Add tag" },
  comment: { ar: "ملاحظة في Bitrix", en: "Bitrix note" },
  whatsapp: { ar: "قالب واتساب", en: "WhatsApp template" },
  crm_move: { ar: "نقل إلى مرحلة", en: "Move to stage" },
  crm_update: { ar: "تحديث بيانات Bitrix", en: "Update CRM fields" },
  task: { ar: "مهمة للفريق", en: "Team task" },
  move_status: { ar: "نقل حالة العميل", en: "Move the lead" },
  start_nurture: { ar: "بدء رسائل التوعية", en: "Start nurture" },
  wait: { ar: "انتظار", en: "Wait" },
  wait_event: { ar: "انتظار حدث", en: "Wait for event" },
  wait_meeting: { ar: "وقت من الموعد", en: "Time around the meeting" },
  condition: { ar: "شرط", en: "Condition" },
  split: { ar: "تقسيم A/B", en: "A/B split" },
  exit: { ar: "النهاية", en: "Exit" },
};

export const HANDLES: Record<NodeKind, string[]> = {
  trigger: ["next"],
  send_email: ["next"],
  rep_task: ["next"],
  add_tag: ["next"],
  comment: ["next"],
  whatsapp: ["next"],
  crm_move: ["next"],
  crm_update: ["next"],
  task: ["next"],
  move_status: ["next"],
  start_nurture: ["next"],
  wait: ["next"],
  wait_event: ["event", "timeout"],
  wait_meeting: ["next", "passed"],
  condition: ["yes", "no"],
  split: ["a", "b"],
  exit: [],
};

export const HANDLE_LABEL: Record<string, Text> = {
  next: { ar: "التالي", en: "Next" },
  yes: { ar: "نعم", en: "Yes" },
  no: { ar: "لا", en: "No" },
  a: { ar: "A", en: "A" },
  b: { ar: "B", en: "B" },
  event: { ar: "حدث", en: "Happened" },
  timeout: { ar: "انتهت المهلة", en: "Timed out" },
  passed: { ar: "فات الوقت", en: "Too late" },
};

export const PALETTE: NodeKind[] = ["send_email", "rep_task", "add_tag", "comment", "whatsapp", "crm_move", "crm_update", "wait", "wait_event", "condition", "split", "exit"];

export const EVENT_LABEL: Record<string, Text> = {
  lead_created: { ar: "عميل محتمل جديد (نموذج)", en: "New lead (form)" },
  demo_requested: { ar: "حجز جلسة استشارية", en: "Consultation booked" },
  demo_attended: { ar: "حضر الجلسة", en: "Attended the session" },
  demo_noshow: { ar: "لم يحضر الجلسة", en: "Missed the session" },
  nurture_started: { ar: "بدأ الرعاية", en: "Nurture started" },
  proposal_sent: { ar: "أُرسل العرض", en: "Proposal sent" },
  deal_won: { ar: "كسب الصفقة", en: "Deal won" },
  deal_lost: { ar: "خسارة الصفقة", en: "Deal lost" },
  visitor_known: { ar: "زائر ترك بريده", en: "Visitor left an email" },
  dm_invited: { ar: "دعوة صاحب القرار", en: "Decision maker invited" },
  dm_meeting_booked: { ar: "صاحب القرار حجز", en: "Decision maker booked" },
  pricing_visit: { ar: "عاد لصفحة الباقات", en: "Back on pricing" },
};

export const ON_LABEL: Record<string, Text> = {
  event: { ar: "حدث في الرحلة", en: "Journey event" },
  tag_added: { ar: "أُضيف وسم", en: "Tag added" },
  signal: { ar: "إشارة اهتمام", en: "Intent signal" },
  intent: { ar: "بلغت درجة الاهتمام", en: "Intent score reached" },
  stage: { ar: "دخل مرحلة في CRM", en: "Entered a CRM stage" },
};

export const UNIT_LABEL: Record<string, Text> = {
  minutes: { ar: "دقيقة", en: "minutes" },
  hours: { ar: "ساعة", en: "hours" },
  days: { ar: "يوم", en: "days" },
};

export const CHECK_LABEL: Record<string, Text> = {
  has_tag: { ar: "لديه وسم", en: "Has tag" },
  intent_at_least: { ar: "درجة الاهتمام على الأقل", en: "Intent score at least" },
  is_lead: { ar: "عميل محتمل في CRM", en: "Is a CRM lead" },
  is_deal: { ar: "أصبح صفقة", en: "Is a deal" },
  meeting_moved: { ar: "الموعد تغيّر (ليس أول حجز)", en: "The meeting was moved (not the first booking)" },
  no_answer_level: { ar: "رقم محاولة الاتصال", en: "Call attempt number" },
};

export const MOVE_LABEL: Record<string, Text> = {
  no_answer_2: { ar: "لم يرد 2", en: "No Answer 2" },
  no_answer_3: { ar: "لم يرد 3", en: "No Answer 3" },
  nurture: { ar: "متردد / Nurturing", en: "Nurturing" },
};

export const STATUS_BADGE = {
  draft: { label: { ar: "مسودة", en: "Draft" }, tone: "neutral" },
  published: { label: { ar: "منشور", en: "Live" }, tone: "success" },
  paused: { label: { ar: "موقوف", en: "Paused" }, tone: "warning" },
  archived: { label: { ar: "مؤرشف", en: "Archived" }, tone: "neutral" },
} as const;

export function defaults(kind: NodeKind): Record<string, unknown> {
  switch (kind) {
    case "send_email":
      return { template_key: "", capped: true };
    case "rep_task":
      return { signal: "" };
    case "add_tag":
      return { tag: "" };
    case "comment":
      return { text: "" };
    case "whatsapp":
      return { template: "" };
    case "crm_move":
      return { stage: "" };
    case "crm_update":
      return { fields: { comments: "" } };
    case "task":
      return { title: "", description: "", to: "rep", due_hours: 4 };
    case "move_status":
      return { to: "" };
    case "start_nurture":
      return { delay_days: 7 };
    case "wait_meeting":
      return { when: "before", amount: 1, unit: "hours" };
    case "wait":
      return { amount: 1, unit: "days", business_hours: true };
    case "wait_event":
      return { on: "signal", value: "visited_pricing", timeout_days: 7 };
    case "condition":
      return { check: "has_tag", value: "" };
    case "split":
      return { percent_a: 50 };
    default:
      return {};
  }
}

const txt = (t: T, l: Text | undefined, fallback: string) => (l ? t(l.ar, l.en) : fallback);

function onText(t: T, on: unknown, value: unknown): string {
  if (on === "event") return txt(t, EVENT_LABEL[String(value)], String(value ?? ""));
  if (on === "intent") return `${t("اهتمام", "intent")} ≥ ${value ?? "?"}`;
  return `${txt(t, ON_LABEL[String(on)], String(on))}: ${value ?? "?"}`;
}

/** One line under the step title: what the step is set to do. */
export function summary(node: FlowNode, t: T): string {
  const p = node.props;
  switch (node.type) {
    case "trigger":
      return p.on ? onText(t, p.on, p.value) : ""; // a journey's start is fixed
    case "send_email":
      return (p.template_key ? txt(t, EMAIL_NAMES[String(p.template_key)], String(p.template_key)) : t("اختر بريدًا", "choose an email")) + (p.branch ? ` · ${t("فرع", "variant")} ${p.branch}` : "");
    case "rep_task":
      return String(p.signal || t("اختر مهمة", "choose a task"));
    case "add_tag":
      return String(p.tag || t("اكتب الوسم", "type a tag"));
    case "comment":
      return String(p.text || t("نص الملاحظة", "note text")).slice(0, 60);
    case "whatsapp":
      return p.template ? txt(t, MESSAGE_NAMES[String(p.template)], String(p.template)) : t("اختر قالبًا", "choose a template");
    case "crm_move":
      return String(p.stage || t("اختر مرحلة", "choose a stage"));
    case "crm_update": {
      const keys = Object.keys((p.fields as Record<string, unknown> | undefined) ?? {});
      return keys.length ? keys.join(", ") : t("اختر الحقول", "choose fields");
    }
    case "task":
      return String(p.title || t("اكتب عنوان المهمة", "type the task title"));
    case "move_status":
      return p.to ? txt(t, MOVE_LABEL[String(p.to)], String(p.to)) : t("اختر الحالة", "choose a status");
    case "start_nurture":
      return Number(p.delay_days) ? t(`بعد ${p.delay_days} يوم`, `after ${p.delay_days} days`) : t("فورًا", "at once");
    case "wait_meeting":
      return `${p.amount ?? "?"} ${txt(t, UNIT_LABEL[String(p.unit)], String(p.unit))} ${p.when === "after" ? t("بعد الموعد", "after the meeting") : t("قبل الموعد", "before the meeting")}`;
    case "wait":
      return `${p.amount ?? "?"} ${txt(t, UNIT_LABEL[String(p.unit)], String(p.unit))}${p.business_hours === false ? "" : ` · ${t("أوقات العمل", "business hours")}`}`;
    case "wait_event":
      return `${onText(t, p.on, p.value)} · ${t("مهلة", "timeout")} ${p.timeout_days ?? "?"} ${t("يوم", "d")}`;
    case "condition":
      return ["is_lead", "is_deal", "meeting_moved"].includes(String(p.check)) ? txt(t, CHECK_LABEL[String(p.check)], String(p.check)) : `${txt(t, CHECK_LABEL[String(p.check)], String(p.check))}: ${p.value ?? "?"}`;
    case "split":
      return `A ${p.percent_a ?? 50}% · B ${100 - Number(p.percent_a ?? 50)}%`;
    default:
      return "";
  }
}

/** Hours from the start, in days once it is two days or more: "+10d 2h". */
export function afterText(hours: number, t: T): string {
  const h = Math.round(hours * 100) / 100;
  if (h < 48) return `+${h}${t("س", "h")}`;
  const rest = Math.round((h % 24) * 10) / 10;
  return `+${Math.floor(h / 24)}${t("ي", "d")}${rest ? ` ${rest}${t("س", "h")}` : ""}`;
}

export type StepData = { node: FlowNode; issues: Issue[]; readOnly: boolean; trace?: { at: number; handle?: string } | null };

export function toFlow(graph: FlowGraph, issues: Issue[], readOnly: boolean): { nodes: Node<StepData>[]; edges: Edge[] } {
  return {
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      type: "step",
      position: n.position ?? { x: 0, y: 0 },
      data: { node: n, issues: issues.filter((i) => i.node === n.id), readOnly },
      deletable: !readOnly && n.type !== "trigger",
    })),
    edges: graph.edges.map((e) => edgeOf(e, issues)),
  };
}

export function edgeOf(e: FlowEdge, issues: Issue[] = []): Edge {
  const bad = issues.some((i) => i.edge === e.id && i.level === "error");
  return {
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.handle,
    label: e.handle === "next" ? undefined : e.handle,
    data: { handle: e.handle },
    style: bad ? { stroke: "var(--danger)", strokeWidth: 2 } : { strokeWidth: 2 },
  };
}

export function fromFlow(nodes: Node<StepData>[], edges: Edge[]): FlowGraph {
  return {
    schema_version: 1,
    nodes: nodes.map((n) => ({ ...n.data.node, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) } })),
    edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, handle: e.sourceHandle ?? "next" })),
  };
}

export function newId(prefix: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  for (let i = 1; ; i += 1) {
    const id = `${prefix}${i}`;
    if (!used.has(id)) return id;
  }
}

export const SHORT: Record<NodeKind, string> = {
  trigger: "t",
  send_email: "mail",
  rep_task: "task",
  add_tag: "tag",
  comment: "note",
  whatsapp: "wa",
  crm_move: "move",
  crm_update: "upd",
  task: "todo",
  move_status: "move",
  start_nurture: "nurture",
  wait: "wait",
  wait_event: "evt",
  wait_meeting: "at",
  condition: "if",
  split: "ab",
  exit: "end",
};

export function emailLabel(catalog: FlowCatalog | undefined, key: string): string {
  const hit = catalog?.emails.find((e) => e.key === key);
  return hit?.subject ? `${key} — ${hit.subject}` : key;
}

/** Arabic text for the server's problem codes (the server sends English; unknown codes keep it). */
const ISSUE_AR: Record<string, string> = {
  bad_graph: "التدفق غير صالح",
  bad_version: "إصدار مخطط غير مدعوم",
  too_big: "التدفق كبير جدًا",
  bad_id: "معرّف خطوة غير صالح",
  duplicate_id: "معرّف الخطوة مكرر",
  bad_type: "نوع خطوة غير معروف",
  trigger_count: "يجب أن يكون للتدفق بداية واحدة فقط",
  bad_edge: "رابط غير صالح",
  dangling_edge: "رابط يشير إلى خطوة غير موجودة",
  self_loop: "لا يمكن ربط الخطوة بنفسها",
  into_trigger: "لا يمكن الربط إلى البداية",
  bad_handle: "مخرج غير صالح لهذه الخطوة",
  double_edge: "كل مخرج يرتبط بخطوة واحدة فقط",
  open_exit: "مخرج غير مربوط",
  unreachable: "هذه الخطوة لن تعمل أبدًا (غير مربوطة بالمسار)",
  no_action: "التدفق لا يفعل شيئًا بعد",
  cycle: "التدفق يعود على نفسه",
  bad_on: "اختر ما يبدأ هذه الخطوة",
  bad_event: "حدث غير معروف",
  bad_tag: "الوسم يجب أن يكون بالشكل group:value",
  bad_tags: "قائمة وسوم غير صالحة",
  bad_signal: "اختر قيمة صحيحة",
  bad_intent: "الدرجة بين 1 و500",
  bad_reentry: "تكرار الدخول: مرة واحدة أو شهريًا",
  missing_template: "اختر القالب",
  unpublished_email: "هذا البريد ليس له نص منشور",
  bad_branch: "مجموعة النسخ يجب أن تكون مجموعة وسوم مثل pain",
  reserved_tag: "هذا الوسم خاص بالرحلات ولا يمكن للتدفق كتابته",
  bad_text: "النص فارغ أو أطول من المسموح",
  unknown_whatsapp: "القالب غير موجود في كتالوج واتساب",
  bad_wait: "حدد مدة انتظار صحيحة (حتى 180 يومًا)",
  bad_timeout: "مهلة غير صالحة",
  bad_check: "اختر الشرط",
  bad_split: "نسبة الفرع A بين 1 و99",
  bad_stage: "اختر مرحلة بالشكل lead:<id> أو deal:<id>",
  unknown_stage: "المرحلة غير موجودة في خريطة المراحل؛ زامن من Bitrix",
  bad_fields: "اختر حقلًا واحدًا على الأقل",
  bad_field: "حقل لا يمكن للتدفق كتابته أو قيمة طويلة",
  // Sales journeys
  unknown_email: "هذا البريد لا يمكن للرحلة إرساله",
  needs_meeting: "هذه الخطوة تحتاج موعدًا، ولا موعد في هذه الرحلة",
  not_here: "هذه الخطوة غير متاحة في هذه الرحلة",
  bad_journey_tag: "اختر وسمًا من القائمة",
  bad_variable: "متغير غير متاح في هذا النص",
  bad_assignee: "المهمة للمندوب أو المدير",
  bad_deadline: "الموعد النهائي من 1 إلى 720 ساعة عمل",
  bad_move: "اختر الحالة التي ينتقل إليها العميل",
  booking_link: "روابط الحجز الذاتي لم تعد مستخدمة",
};

export function issueText(issue: Issue, lang: "ar" | "en"): string {
  if (lang === "en") return issue.message;
  const base = ISSUE_AR[issue.code];
  if (!base) return issue.message;
  const quoted = issue.message.match(/'([^']+)'/);
  return quoted && ["unpublished_email", "bad_event", "reserved_tag", "unknown_whatsapp", "open_exit", "unknown_stage", "bad_field"].includes(issue.code) ? `${base}: ${quoted[1]}` : base;
}
