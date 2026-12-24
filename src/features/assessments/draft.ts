import type { AssessmentDraft, AssessmentIssue, DraftField, DraftLevel, DraftQuestion } from "@/lib/api/assessments";

/** Pure edits of an assessment's draft. Ids never change: earlier answers point at them. */

export type SectionId = "start" | "axes" | "questions" | "contact" | "levels" | "cta" | "team";
/** The site's screen a part of the editor belongs to. */
export type PreviewScreen = { name: "intro" | "question" | "contact" | "result"; id?: string };

export const LIMITS = { axes: 12, questions: 60, options: 12, levels: 10, items: 10 };
/** The result email and the lead need these two. */
export const LOCKED_FIELDS = ["full_name", "email"];

export function newId(prefix: string, taken: readonly { id: string }[]): string {
  for (;;) {
    const id = `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
    if (!taken.some((item) => item.id === id)) return id;
  }
}

export function move<T>(list: T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (to < 0 || to >= list.length) return list;
  const next = list.slice();
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

export const replaceAt = <T,>(list: T[], index: number, patch: Partial<T>): T[] => list.map((item, i) => (i === index ? { ...item, ...patch } : item));
export const without = <T,>(list: T[], index: number): T[] => list.filter((_, i) => i !== index);

export function newQuestion(draft: AssessmentDraft): DraftQuestion {
  return {
    id: newId("q", draft.questions),
    axis: draft.questions.at(-1)?.axis ?? draft.axes[0]?.id ?? null,
    label: "",
    options: [1, 2, 3, 4].map((points) => ({ id: `o${points}`, label: "", points })),
  };
}

/** A question that gets an axis needs points on every answer. */
export function setAxis(question: DraftQuestion, axis: string | null): DraftQuestion {
  if (axis === null) return { ...question, axis };
  return { ...question, axis, options: question.options.map((option, i) => ({ ...option, points: option.points ?? i + 1 })) };
}

/** Questions with the tie-break kept in step: it never points at something that is gone. */
export function setQuestions(draft: AssessmentDraft, questions: DraftQuestion[]): AssessmentDraft {
  const next = { ...draft, questions };
  const tie = draft.tie_break;
  if (!tie) return next;
  const question = questions.find((q) => q.id === tie.question);
  if (!question) {
    delete next.tie_break;
    return next;
  }
  const kept = Object.entries(tie.axes).filter(([option]) => question.options.some((o) => o.id === option));
  if (kept.length !== Object.keys(tie.axes).length) next.tie_break = { ...tie, axes: Object.fromEntries(kept) };
  return next;
}

export function removeAxis(draft: AssessmentDraft, index: number): AssessmentDraft {
  const { id } = draft.axes[index];
  const next = { ...draft, axes: without(draft.axes, index) };
  if (draft.tie_break) next.tie_break = { ...draft.tie_break, axes: Object.fromEntries(Object.entries(draft.tie_break.axes).filter(([, axis]) => axis !== id)) };
  return next;
}

/** Only the end of a level is typed. Each starts after the one before and the last ends at 100. */
export function linkLevels(levels: DraftLevel[]): DraftLevel[] {
  let min = 0;
  return levels.map((level, i) => {
    const linked = { ...level, min, max: i === levels.length - 1 ? 100 : level.max };
    min = (linked.max ?? min) + 1;
    return linked;
  });
}

/** Splits the last level in two. */
export function addLevel(draft: AssessmentDraft): DraftLevel[] {
  const last = draft.levels.at(-1);
  const level: DraftLevel = { id: newId("level", draft.levels), min: 0, max: 100, name: "", title: "", body: "", steps: [], solution: "" };
  if (!last) return linkLevels([level]);
  return linkLevels([...draft.levels.slice(0, -1), { ...last, max: Math.floor((last.min + 100) / 2) }, level]);
}

export const CONTACT_FIELDS: { id: string; label: string; en: string }[] = [
  { id: "full_name", label: "الاسم الكامل", en: "Full name" },
  { id: "company", label: "اسم الشركة", en: "Company" },
  { id: "job_title", label: "المسمى الوظيفي", en: "Job title" },
  { id: "team_size", label: "حجم الفريق", en: "Team size" },
  { id: "phone", label: "رقم الجوال (واتساب)", en: "Phone" },
  { id: "email", label: "البريد الإلكتروني للعمل", en: "Email" },
];

export function newField(id: string): DraftField {
  const label = CONTACT_FIELDS.find((field) => field.id === id)?.label ?? id;
  if (id !== "team_size") return { id, label, required: true };
  // The analytics compare these groups between assessments: the ids match the first one's.
  return { id, label, required: true, options: [{ id: "1_5", label: "1–5" }, { id: "6_15", label: "6–15" }, { id: "16_50", label: "16–50" }, { id: "gt50", label: "أكثر من 50" }] };
}

/** Arabic digits, spaces and a leading + or 00 are fine to type. */
export function waNumber(value: string): string {
  const latin = value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  return latin.replace(/\D/g, "").replace(/^00/, "");
}

/** Where an issue is: the section, and the question or level in it. */
export function placeOf(issue: AssessmentIssue): { section: SectionId; index?: number } {
  const [, root, index] = issue.path.split("/");
  const at = index !== undefined && /^\d+$/.test(index) ? Number(index) : undefined;
  if (root === "questions" || root === "levels") return { section: root, index: at };
  if (root === "axes" || root === "tie_break") return { section: "axes" };
  if (root === "contact" || root === "cta") return { section: root };
  if (root === "slug" || root === "settings") return { section: "team" };
  return { section: "start" };
}
