import { apiGet, apiPost, apiPut, apiRaw } from "@/lib/api/client";
import type { PageResult } from "@/components/ui/paged-list";

/** Assessments of the Sales Academy site (`/admin/crm/assessments`, b2b_backend only). */
const A = "/admin/crm/assessments";

export type AssessmentStatus = "draft" | "published" | "archived";
/** `path` is a JSON pointer into the draft (`/questions/2/label`). */
export type AssessmentIssue = { path: string; message: string };

export type DraftOption = { id: string; label: string; points?: number };
export type DraftQuestion = { id: string; axis: string | null; label: string; options: DraftOption[] };
export type DraftField = { id: string; label: string; required: boolean; options?: { id: string; label: string }[] };
export type DraftLevel = { id: string; min: number; max: number; name: string; title: string; body: string; steps: string[]; solution: string; solution_url?: string };
/** The editable content (`domain/assessments.py` holds the rules). */
export type AssessmentDraft = {
  schema_version: 1;
  title: string;
  summary: string;
  minutes: number;
  intro: { title: string; subtitle: string; benefits: string[]; button: string; trust: string };
  axes: { id: string; label: string }[];
  questions: DraftQuestion[];
  contact: { title: string; button: string; privacy: string; fields: DraftField[] };
  levels: DraftLevel[];
  /** When two axes are equally weak, the answer to this question decides which comes first. */
  tie_break?: { question: string; axes: Record<string, string> };
  cta: { title: string; body: string; book_label: string; book_url: string; whatsapp_label: string; whatsapp_number?: string; whatsapp_text: string };
};
export type TeamSettings = { notify?: string[]; assigned_by_id?: number | null };

export type AssessmentRow = {
  assessment_id: string;
  slug: string;
  title: string;
  status: AssessmentStatus;
  live_version: number | null;
  published_at: string | null;
  updated_at: string;
  updated_by: string | null;
  started: number;
  completed: number;
  completion_rate: number | null;
  avg_score: number | null;
};

export type Assessment = {
  assessment_id: string;
  slug: string;
  title: string;
  status: AssessmentStatus;
  revision: number;
  draft: AssessmentDraft;
  settings: TeamSettings;
  updated_at: string;
  updated_by: string | null;
  url: string;
  /** What must be fixed before the draft can be published. */
  issues: AssessmentIssue[];
  unpublished_changes: boolean;
  versions: { version_id: string; version: number; published_at: string; published_by: string | null; live: boolean }[];
};

/** `question` and `option` go together: only people who gave that answer. */
export type AssessmentFilters = {
  from?: string;
  to?: string;
  version_id?: string;
  team_size?: string;
  level?: string;
  source?: string;
  question?: string;
  option?: string;
};
export type ResponseFilters = AssessmentFilters & { status?: string; search?: string };

export type Band = "strong" | "medium" | "weak";

export type AssessmentAnalytics = {
  /** `started` and `completion_rate` are null when a filter only finished attempts can match is on. */
  totals: { started: number | null; completed: number; completion_rate: number | null; avg_score: number | null };
  versions: { version_id: string; version: number; published_at: string }[];
  days: string[];
  series: { key: "started" | "completed"; total: number; points: number[] }[];
  funnel: { key: string; label: string | null; count: number; lost: number; percent: number | null }[] | null;
  scores: { from: number; to: number; count: number }[];
  levels: { id: string; name: string; min: number; max: number; count: number; percent: number | null }[];
  axes: ({ id: string; label: string; average: number | null } & Record<Band, number>)[];
  questions: {
    id: string;
    label: string;
    axis: string | null;
    scored: boolean;
    retired: boolean;
    answered: number;
    options: { id: string; label: string; retired: boolean; count: number; percent: number | null }[];
  }[];
  team_sizes: { id: string; label: string; count: number }[];
  by_team_size: { question_id: string; label: string; team_sizes: { id: string; label: string }[]; rows: { id: string; label: string; counts: number[] }[] }[];
  sources: { source: string; started: number | null; completed: number; avg_score: number | null }[];
};

export type AssessmentPerson = {
  response_id: string;
  status: "started" | "completed";
  answered: number;
  questions: number;
  version: number;
  full_name: string | null;
  company: string | null;
  job_title: string | null;
  team_size: string | null;
  phone: string | null;
  email: string | null;
  score: number | null;
  level: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  started_at: string;
  completed_at: string | null;
  bitrix_lead_id: number | null;
  team_status: string | null;
  email_status: string | null;
  result_url: string | null;
};

export type AssessmentResponse = AssessmentPerson & {
  answers: { question_id: string; number: number; axis: string | null; question: string; answer: string | null; points: number | null }[];
  result: { score: number; level: { name: string }; axes: { id: string; label: string; percent: number; band: Band; band_label: string }[]; priorities: string[] } | null;
};

export const assessmentKeys = {
  all: ["assessments"] as const,
  list: ["assessments", "list"] as const,
  one: (id: string) => ["assessments", id, "detail"] as const,
  analytics: (id: string, filters: AssessmentFilters) => ["assessments", id, "analytics", filters] as const,
  responses: (id: string, query: object) => ["assessments", id, "responses", query] as const,
  response: (id: string, responseId: string) => ["assessments", id, "response", responseId] as const,
};

const at = (id: string) => ({ path: { assessment_id: id } });

export const assessments = {
  list: () => apiGet<{ items: AssessmentRow[] }>(A).then((data) => data.items),
  get: (id: string) => apiGet<Assessment>(`${A}/{assessment_id}`, at(id)),
  /** Blank, or a copy of `copy_from`. */
  create: (body: { title: string; slug: string; copy_from?: string }) => apiPost<Assessment>(A, { body }),
  /** Saves the draft; the site changes only on publish. */
  update: (id: string, body: { base_revision: number; draft?: AssessmentDraft; settings?: TeamSettings; slug?: string }) =>
    apiPut<Assessment>(`${A}/{assessment_id}`, { ...at(id), body }),
  publish: (id: string, base_revision: number) => apiPost<Assessment>(`${A}/{assessment_id}/publish`, { ...at(id), body: { base_revision } }),
  setStatus: (id: string, status: "draft" | "archived") => apiPost<Assessment>(`${A}/{assessment_id}/status`, { ...at(id), body: { status } }),
  analytics: (id: string, filters: AssessmentFilters) => apiGet<AssessmentAnalytics>(`${A}/{assessment_id}/analytics`, { ...at(id), query: filters }),
  responses: (id: string, query: ResponseFilters & { limit: number; offset: number }) =>
    apiGet<PageResult<AssessmentPerson>>(`${A}/{assessment_id}/responses`, { ...at(id), query }),
  response: (id: string, responseId: string) =>
    apiGet<AssessmentResponse>(`${A}/{assessment_id}/responses/{response_id}`, { path: { assessment_id: id, response_id: responseId } }),
  export: async (id: string, query: ResponseFilters) => {
    const res = await apiRaw("GET", `${A}/{assessment_id}/export`, { ...at(id), query });
    const name = /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") ?? "")?.[1];
    return { blob: await res.blob(), filename: name ?? "assessment.xlsx" };
  },
};
