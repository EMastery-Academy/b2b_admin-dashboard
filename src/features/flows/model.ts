import type { Edge, Node } from "@xyflow/react";

import type { FlowCatalog, FlowEdge, FlowGraph, FlowNode, Issue, NodeKind } from "@/lib/api/flows";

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
  wait: "control",
  wait_event: "control",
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
  wait: { ar: "انتظار", en: "Wait" },
  wait_event: { ar: "انتظار حدث", en: "Wait for event" },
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
  wait: ["next"],
  wait_event: ["event", "timeout"],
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
      return onText(t, p.on, p.value);
    case "send_email":
      return String(p.template_key || t("اختر بريدًا", "choose an email")) + (p.branch ? ` · ${t("فرع", "variant")} ${p.branch}` : "");
    case "rep_task":
      return String(p.signal || t("اختر مهمة", "choose a task"));
    case "add_tag":
      return String(p.tag || t("اكتب الوسم", "type a tag"));
    case "comment":
      return String(p.text || t("نص الملاحظة", "note text")).slice(0, 60);
    case "whatsapp":
      return String(p.template || t("اختر قالبًا", "choose a template"));
    case "crm_move":
      return String(p.stage || t("اختر مرحلة", "choose a stage"));
    case "crm_update": {
      const keys = Object.keys((p.fields as Record<string, unknown> | undefined) ?? {});
      return keys.length ? keys.join(", ") : t("اختر الحقول", "choose fields");
    }
    case "wait":
      return `${p.amount ?? "?"} ${txt(t, UNIT_LABEL[String(p.unit)], String(p.unit))}${p.business_hours === false ? "" : ` · ${t("أوقات العمل", "business hours")}`}`;
    case "wait_event":
      return `${onText(t, p.on, p.value)} · ${t("مهلة", "timeout")} ${p.timeout_days ?? "?"} ${t("يوم", "d")}`;
    case "condition":
      return p.check === "is_lead" ? txt(t, CHECK_LABEL.is_lead, "is lead") : `${txt(t, CHECK_LABEL[String(p.check)], String(p.check))}: ${p.value ?? "?"}`;
    case "split":
      return `A ${p.percent_a ?? 50}% · B ${100 - Number(p.percent_a ?? 50)}%`;
    default:
      return "";
  }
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
  wait: "wait",
  wait_event: "evt",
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
  bad_text: "نص الملاحظة من 1 إلى 1000 حرف",
  unknown_whatsapp: "القالب غير موجود في كتالوج واتساب",
  bad_wait: "حدد مدة انتظار صحيحة (حتى 180 يومًا)",
  bad_timeout: "مهلة غير صالحة",
  bad_check: "اختر الشرط",
  bad_split: "نسبة الفرع A بين 1 و99",
  bad_stage: "اختر مرحلة بالشكل lead:<id> أو deal:<id>",
  unknown_stage: "المرحلة غير موجودة في خريطة المراحل؛ زامن من Bitrix",
  bad_fields: "اختر حقلًا واحدًا على الأقل",
  bad_field: "حقل لا يمكن للتدفق كتابته أو قيمة طويلة",
};

export function issueText(issue: Issue, lang: "ar" | "en"): string {
  if (lang === "en") return issue.message;
  const base = ISSUE_AR[issue.code];
  if (!base) return issue.message;
  const quoted = issue.message.match(/'([^']+)'/);
  return quoted && ["unpublished_email", "bad_event", "reserved_tag", "unknown_whatsapp", "open_exit", "unknown_stage", "bad_field"].includes(issue.code) ? `${base}: ${quoted[1]}` : base;
}
