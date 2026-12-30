import { apiDelete, apiGet, apiPatch, apiPost, apiPut, apiRaw } from "@/lib/api/client";
import type { PageResult } from "@/components/ui/paged-list";

/**
 * The CRM admin API (`/admin/crm/*`), identical on newwebsitebackend and b2b_backend.
 * Every path used here is listed in `endpoints.json` and checked by `npm run api:parity`.
 */

export type Range = { from?: string; to?: string };
export type Page<T> = PageResult<T>;

// ------------------------------------------------------------------ stats

export type Kpi = { value: number; previous: number; delta: number | null };
export type Breakdown = { key: string; count: number };
export type MessageTotals = Record<"email" | "whatsapp", Record<"succeeded" | "failed" | "skipped" | "pending" | "total", number>>;

export type Overview = {
  range: { from: string; to: string };
  leads: Kpi;
  booked: Kpi;
  attended: Kpi;
  quotes: Kpi;
  won: Kpi;
  lead_to_won: number | null;
  by_source: Breakdown[];
  by_country: Breakdown[];
  journeys: Record<string, number>;
  messages: MessageTotals;
};

export type FunnelOut = {
  range: { from: string; to: string };
  steps: { tag: string; count: number; from_previous: number | null; from_top: number | null }[];
  exits: { tag: string; count: number }[];
};

export type Series = { key: string; total: number; points: number[] };
export type SeriesOut = { range: { from: string; to: string }; days: string[]; series: Series[]; total: number };
export type MessagesOut = SeriesOut & { totals: MessageTotals };
export type LeadGroup = "source" | "utm_source" | "country" | "stage" | "status";

// ------------------------------------------------------------------ leads / deals / feeds

export type Lead = {
  lead_id: string;
  source: string;
  status: string;
  stage: string | null;
  /** Exact Bitrix lead status (the board column). */
  bitrix_status_id?: string | null;
  company: string | null;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  employees_band: string | null;
  sales_employees: number | null;
  country_code: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  bitrix_lead_id: number | null;
  bitrix_deal_id: number | null;
  assigned_user_id: number | null;
  created_at: string;
  updated_at: string;
  channel: string | null;
  segments: string[];
  segment_tags: string[];
};

export type Execution = {
  workflow_id: string;
  kind: string;
  stage: string | null;
  bitrix_stage_id: string | null;
  current_step: string | null;
  status: string;
  next_run_at: string | null;
  started_at: string;
  updated_at: string;
};

export type Step = {
  workflow_id: string;
  step_key: string;
  action: string;
  status: string;
  attempts: number;
  provider_reference: string | null;
  detail: string | null;
  error: string | null;
  created_at: string;
  executed_at: string | null;
};

export type LeadDetail = { lead: Lead; executions: Execution[]; steps: Step[] };

export type StepFeedItem = Step & {
  workflow_kind: string;
  lead_id: string | null;
  bitrix_entity_id: number | null;
  company: string | null;
  full_name: string | null;
};

export type Deal = {
  workflow_id: string;
  bitrix_deal_id: number | null;
  stage: string | null;
  bitrix_stage_id: string | null;
  status: string;
  current_step: string | null;
  next_run_at: string | null;
  started_at: string;
  updated_at: string;
  lead_id: string | null;
  company: string | null;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  assigned_user_id: number | null;
  sales_employees: number | null;
};

export type InboundEvent = {
  event_id: string;
  source: string;
  event_type: string;
  entity_type: string;
  entity_id: number;
  status: string;
  attempts: number;
  error: string | null;
  received_at: string;
  processed_at: string | null;
};
export type InboundPage = Page<InboundEvent> & {
  last_24h: { source: string; status: string; count: number; last_received_at: string | null }[];
};

export type JourneyWorkflow = {
  execution: { workflow_id: string; kind: string; status: string | null; stage?: string | null; current_step?: string | null; next_run_at?: string | null };
  temporal: { workflow_id: string; status: string | null; state?: Record<string, unknown> | null } | null;
};
export type JourneyState = {
  lead_id: string;
  lead_status: string | null;
  stage: string | null;
  bitrix_lead_id: number | null;
  bitrix_deal_id: number | null;
  workflows: JourneyWorkflow[];
};
export type JourneyStop = { lead_id: string; stopped: string[]; not_running: string[] };
export type MoveResult = { entity: "lead" | "deal"; id: string; from: string | null; to: string; to_name?: string; changed: boolean; detail?: string; woke?: string | null };
export type LeadSync = {
  checked: number;
  deleted: number;
  updated: number;
  errors: number;
  deleted_leads: { lead_id: string; bitrix_lead_id: number | null; name: string | null }[];
};

export type StageMapRow = {
  entity_type: "lead" | "deal";
  bitrix_stage_id: string;
  category_id: number;
  name: string | null;
  semantics: string | null;
  semantic_key: string | null;
  sort_order: number;
};

// ------------------------------------------------------------------ marketing

export type MarketingStats = {
  range: { from: string; to: string };
  contacts: number;
  hot_contacts: number;
  hot_threshold: number;
  days: string[];
  signals: Series[];
  signal_total: number;
  points: Series[];
  runs: { automation: string; status: string; count: number }[];
};

export type Contact = {
  email: string;
  full_name: string | null;
  company: string | null;
  lead_id: string | null;
  tags: string[];
  intent_score: number;
  last_signal_at: string | null;
  last_marketing_email_at: string | null;
  intent_alerted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type TagsOut = { contacts: number; groups: { group: string; tags: { tag: string; count: number }[]; total: number }[] };

export type Run = {
  workflow_id: string;
  automation: string;
  lead_id: string | null;
  status: string;
  current_step: string | null;
  detail: string | null;
  started_at: string;
  updated_at: string;
  email: string | null;
  company: string | null;
};

export type LeadFacets = {
  total: number;
  counted: number;
  funnel: Record<string, number>;
  flags: Record<string, number>;
  segments: Record<string, number>;
  tags: Record<string, number>;
  statuses: Record<string, number>;
  stages: Record<string, number>;
};

export type PageCandidate = {
  bitrix_deal_id: number;
  title: string | null;
  company: string | null;
  contact_name: string | null;
  email: string | null;
  stage_id: string | null;
  stage_name: string | null;
  amount: number | null;
  currency: string | null;
  assignee_id: string | null;
  assignee_name: string | null;
  modified_at: string | null;
  crm_url: string | null;
  page: { hash: string; url: string; views: number; created_at: string } | null;
};

export type PageCandidates = {
  kind: PageKind;
  stages: { id: string; name: string }[];
  items: PageCandidate[];
  /** True until the cutover: B2C creates pages, this backend only mirrors them. */
  read_only?: boolean;
};

export type PageKind = "offer" | "onboarding" | "needs";

/** Needs pages: where the company is with the form. */
/** Where a draft stopped (1-based index among the steps the company sees). */
export type NeedsStopAt = { id: string; index: number; total: number; title: string; section: string };

export type NeedsStatus = {
  status: "new" | "draft" | "submitted";
  progress_pct: number;
  submitted_at: string | null;
  updated_at: string | null;
  respondent_name?: string | null;
  step?: NeedsStopAt | null;
  people?: number;
  versions?: number;
};

export type NeedsExportFormat = "pdf" | "xlsx" | "csv";

export type CompanyPage = {
  page_hash: string;
  kind: PageKind;
  needs?: NeedsStatus;
  bitrix_deal_id: number | null;
  lead_id: string | null;
  company: string | null;
  slug: string | null;
  url?: string | null;
  views: number;
  first_viewed_at: string | null;
  last_viewed_at: string | null;
  revoked_at: string | null;
  created_at?: string | null;
  [key: string]: unknown;
};

export type FormSubmission = {
  submission_id: string;
  form_key: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  status: string;
  notify_attempts: number;
  notified_to: string | null;
  notified_at: string | null;
  last_error: string | null;
  bitrix_lead_id: number | null;
  created_at: string;
  [key: string]: unknown;
};

// ------------------------------------------------------------------ needs pages (TNA form + brand)

export type NeedsOption = { value: string; label: string; hint?: string };
export type NeedsRow = { id: string; label: string; hint?: string; group?: string; mastery?: boolean };
export type NeedsQuestion = {
  id: string;
  type: string;
  code?: string;
  label: string;
  hint?: string;
  placeholder?: string;
  required?: boolean;
  optional_badge?: boolean;
  hidden?: boolean;
  half?: boolean;
  options?: NeedsOption[];
  rows?: NeedsRow[];
  other?: boolean;
  show_if?: { q: string; in: string[] } | null;
  [key: string]: unknown;
};
export type NeedsStep = { id: string; section: string; section_title?: string; title: string; subtitle?: string; hidden?: boolean; questions: NeedsQuestion[]; [key: string]: unknown };
export type NeedsDoc = { schema_version: number; steps: NeedsStep[]; [key: string]: unknown };
export type NeedsCopy = { hero_title: string; hero_subtitle: string; intro: string; estimated_minutes: string; privacy: string; thanks_title: string; thanks: string };
export type PageRep = { name?: string | null; title?: string | null; phone?: string | null; whatsapp?: string | null; email?: string | null; label?: string | null; photo_url?: string | null };

export type CompanyBrand = {
  brand_id: string;
  company: string;
  slug: string;
  website: string | null;
  primary: string | null;
  accent: string | null;
  ink: string | null;
  font: string;
  logo_url: string | null;
  revision: number;
  updated_at: string | null;
  contrast?: { primary_on_white: number | null; ink_on_white: number | null };
};

export type PageConfig = {
  hash: string;
  kind: PageKind;
  company: string | null;
  slug: string | null;
  bitrix_deal_id: number | null;
  url: string | null;
  revision: number;
  revoked_at: string | null;
  views: number | null;
  rep: PageRep;
  brand: CompanyBrand | null;
  needs: { form: NeedsDoc; copy: NeedsCopy } | null;
  fonts: string[];
};

export type PageConfigPatch = {
  base_revision: number;
  company?: string;
  slug?: string;
  copy?: Partial<NeedsCopy>;
  form?: NeedsDoc;
  rep?: PageRep;
  brand_id?: string;
};

export type BrandPatch = { base_revision: number; company?: string; website?: string | null; primary?: string | null; accent?: string | null; ink?: string | null; font?: string };

/** One sent version, or one person's unsent working copy. */
export type NeedsPick = { kind: "version" | "draft"; id: string };
export type NeedsVersion = { version_id: string; version: number; submitted_at: string; progress_pct: number };
export type NeedsDraft = { response_id: string; updated_at: string; progress_pct: number; step: NeedsStopAt | null };
/** Someone at the company who filled the form (same email = same person). */
export type NeedsPerson = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  last_activity_at: string;
  /** Opens this person's own answers; null when there is none to give. */
  personal_url: string | null;
  versions: NeedsVersion[];
  drafts: NeedsDraft[];
};
export type NeedsAnswerItem = { id: string; code: string | null; label: string; value: string | null; required: boolean; changed?: boolean; previous?: string | null };

export type NeedsAnswers = {
  hash: string;
  company: string | null;
  people: NeedsPerson[];
  totals: { people: number; versions: number; drafts: number };
  /** What the fields below describe; null when nobody started. */
  selected: (NeedsPick & { version: number | null; compared_to: number | null }) | null;
  status: "new" | "draft" | "submitted";
  progress_pct: number;
  step?: NeedsStopAt | null;
  submitted_at: string | null;
  updated_at: string | null;
  respondent_name: string | null;
  respondent_email: string | null;
  respondent_phone: string | null;
  respondent_job_title: string | null;
  sections: { step_id: string; section: string; title: string; answered: number; total: number; items: NeedsAnswerItem[] }[];
};

/** A needs page in numbers (GET /pages/{hash}/analytics). Days are KSA days, oldest first. */
export type NeedsAnalytics = {
  hash: string;
  company: string | null;
  url: string | null;
  created_at: string | null;
  revoked_at: string | null;
  /** `daily_since`: opens are logged one by one from this date; older ones are only in `total`. */
  opens: { total: number; first_at: string | null; last_at: string | null; daily_since: string | null };
  totals: { opens: number; started: number; sent: number; not_sent: number; versions: number; drafts: number; last_sent_at: string | null };
  days: string[];
  series: { key: "opens" | "versions"; total: number; points: number[] }[];
  people: NeedsPerson[];
  versions: { version_id: string; version: number; submitted_at: string; progress_pct: number; name: string | null; email: string | null; job_title: string | null; team_notified: boolean }[];
  /** Who is emailed every time someone sends a version. */
  notify: string[];
};

const pickQuery = (pick?: NeedsPick | null) => (pick ? { [pick.kind === "version" ? "version_id" : "response_id"]: pick.id } : {});

export type NeedsTemplate = { doc: NeedsDoc; revision: number; custom: boolean; updated_at: string | null; updated_by: string | null };

/** 409/422 bodies from the needs endpoints: `{code, errors?: [{path, message}], current_revision?}`. */
export type NeedsIssue = { path: string; message: string };

/** Loose JSON from status/catalog endpoints rendered as key/value lists. */
export type Json = Record<string, unknown>;

// ------------------------------------------------------------------ calls


// ---------------------------------------------------------------- Bitrix records, stages, pipelines (b2b only)

export type BitrixStage = { id: string; name: string; sort: number; group: "open" | "won" | "lost"; pipeline: string | null; color?: string | null };
export type BitrixPipeline = { id: string; name: string };
export type BitrixRecord = {
  ref: { kind: "lead" | "deal" | "contact"; id: string };
  title: string | null;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  position: string | null;
  emails: string[];
  phones: string[];
  website: string | null;
  status: string | null;
  pipeline: string | null;
  assignee_id: string | null;
  contact_id: string | null;
  lead_id: string | null;
  source_description: string | null;
  amount: string | null;
  currency: string | null;
  comments: string | null;
  url: string | null;
};
export type FieldsResult = { entity: string; id: string; changed: string[]; local?: string[] };
export type ConvertResult = { lead_id: string; deal_id: string; contact_id?: string; pipeline: string; stage_id: string; created: boolean; url: string | null; woke?: string | null };
export type PipelineMoveResult = { deal_id: string; from: { pipeline: string; stage_id: string }; pipeline: string; stage_id: string; changed: boolean; leaves_sales_academy_scope: boolean; woke?: string | null };

const C = "admin/crm";

export const crm = {
  overview: (range: Range) => apiGet<Overview>(`${C}/stats/overview`, { query: range }),
  funnel: (range: Range) => apiGet<FunnelOut>(`${C}/stats/funnel`, { query: range }),
  leadSeries: (range: Range, group_by: LeadGroup) => apiGet<SeriesOut>(`${C}/stats/leads`, { query: { ...range, group_by } }),
  messages: (range: Range) => apiGet<MessagesOut>(`${C}/stats/messages`, { query: range }),
  stageCounts: () => apiGet<{ stage: string; count: number }[]>(`${C}/stats/stages`),

  leads: (query: Record<string, string | number | undefined>) => apiGet<Page<Lead>>(`${C}/leads`, { query }),
  leadFacets: () => apiGet<LeadFacets>(`${C}/leads/facets`),
  lead: (leadId: string) => apiGet<LeadDetail>(`${C}/leads/{lead_id}`, { path: { lead_id: leadId } }),
  leadTags: (leadId: string) => apiGet<unknown>(`${C}/leads/{lead_id}/tags`, { path: { lead_id: leadId } }),
  wakeLead: (leadId: string) => apiPost<{ workflow_id: string }>(`${C}/leads/{lead_id}/wake`, { path: { lead_id: leadId } }),
  /** Re-read every open lead from Bitrix: deleted there → hidden here, edits copied. */
  syncLeads: () => apiPost<LeadSync>(`${C}/leads/sync`),
  leadJourney: (leadId: string) => apiGet<JourneyState>(`${C}/leads/{lead_id}/journey`, { path: { lead_id: leadId } }),
  stopJourney: (leadId: string, workflowIds?: string[]) =>
    apiPost<JourneyStop>(`${C}/leads/{lead_id}/journey/stop`, { path: { lead_id: leadId }, body: { workflow_ids: workflowIds ?? null } }),
  /** Move a Sales Academy lead/deal in Bitrix; the journey reacts at once. */
  moveRecord: (entity: "lead" | "deal", id: string | number, statusId: string) =>
    apiPost<MoveResult>(`${C}/bitrix/{entity}/{entity_id}/move`, { path: { entity, entity_id: String(id) }, body: { status_id: statusId } }),
  markNoAnswer: (bitrixLeadId: string | number) =>
    apiPost<MoveResult>(`${C}/bitrix/lead/{entity_id}/no-answer`, { path: { entity_id: String(bitrixLeadId) } }),
  bitrixRecord: (entity: "lead" | "deal", id: string | number) =>
    apiGet<BitrixRecord>(`${C}/bitrix/{entity}/{entity_id}`, { path: { entity, entity_id: String(id) } }),
  /** Edit a lead/deal in Bitrix: neutral names (title, first_name, emails, phones, comments …), custom fields or UF_CRM_ codes. */
  updateRecord: (entity: "lead" | "deal", id: string | number, fields: Json) =>
    apiPatch<FieldsResult>(`${C}/bitrix/{entity}/{entity_id}`, { path: { entity, entity_id: String(id) }, body: { fields } }),
  /** Lead → contact + deal in a pipeline/stage; the lead becomes CONVERTED. Repeating returns the same deal. */
  convertLead: (bitrixLeadId: string | number, body: { pipeline: string; stage_id?: string | null; title?: string | null; amount?: number | null; currency?: string | null }) =>
    apiPost<ConvertResult>(`${C}/bitrix/lead/{entity_id}/convert`, { path: { entity_id: String(bitrixLeadId) }, body }),
  moveDealPipeline: (bitrixDealId: string | number, pipeline: string, stageId?: string | null) =>
    apiPost<PipelineMoveResult>(`${C}/bitrix/deal/{entity_id}/pipeline`, { path: { entity_id: String(bitrixDealId) }, body: { pipeline, stage_id: stageId ?? null } }),
  bitrixPipelines: () => apiGet<{ pipelines: BitrixPipeline[]; sales_academy_pipeline: string | null }>(`${C}/bitrix/pipelines`),
  bitrixStages: (kind: "lead" | "deal", pipeline?: string | null) =>
    apiGet<BitrixStage[]>(`${C}/bitrix/stages`, { query: { kind, pipeline: pipeline ?? undefined } }),
  createStage: (body: { kind: "lead" | "deal"; name: string; pipeline?: string | null; sort?: number | null; color?: string | null; group?: "open" | "lost" }) =>
    apiPost<{ created: BitrixStage }>(`${C}/bitrix/stages`, { body }),
  updateStage: (kind: "lead" | "deal", stageId: string, body: { pipeline?: string | null; name?: string; sort?: number; color?: string }) =>
    apiPatch<{ updated: BitrixStage }>(`${C}/bitrix/stages/{kind}/{stage_id}`, { path: { kind, stage_id: stageId }, body }),
  deleteStage: (kind: "lead" | "deal", stageId: string, pipeline?: string | null) =>
    apiDelete<{ deleted: string }>(`${C}/bitrix/stages/{kind}/{stage_id}`, { path: { kind, stage_id: stageId }, query: { pipeline: pipeline ?? undefined } }),
  createPipeline: (name: string) => apiPost<{ created: BitrixPipeline; stages: BitrixStage[] }>(`${C}/bitrix/pipelines`, { body: { name } }),
  renamePipeline: (id: string, name: string) =>
    apiPatch<Json>(`${C}/bitrix/pipelines/{pipeline_id}`, { path: { pipeline_id: id }, body: { name } }),
  bitrixPermissions: () => apiGet<Json>(`${C}/bitrix/permissions`),
  deals: (query: Record<string, string | number | undefined>) => apiGet<Page<Deal>>(`${C}/deals`, { query }),
  steps: (query: Record<string, string | number | undefined>) => apiGet<Page<StepFeedItem>>(`${C}/steps`, { query }),
  inbound: (query: Record<string, string | number | undefined>) => apiGet<InboundPage>(`${C}/inbound-events`, { query }),

  stages: () => apiGet<StageMapRow[]>(`${C}/stages`),
  syncStages: () => apiPost<StageMapRow[]>(`${C}/stages/sync`),
  setStageKey: (entity: string, stageId: string, semantic_key: string | null) =>
    apiPut<StageMapRow[]>(`${C}/stages/{entity_type}/{bitrix_stage_id}`, { path: { entity_type: entity, bitrix_stage_id: stageId }, body: { semantic_key } }),
  ensureStages: (dryRun: boolean) => apiPost<Json>(`${C}/stages/ensure`, { query: { dry_run: dryRun } }),
  ensureSetup: (dryRun: boolean) => apiPost<Json>(`${C}/setup/ensure`, { query: { dry_run: dryRun } }),
  reconcile: () => apiPost<Json>(`${C}/reconcile`),
  matrix: () => apiGet<Json>(`${C}/matrix`),

  whatsappStatus: () => apiGet<Json>(`${C}/whatsapp/status`),
  whatsappTemplates: (refresh = false) => apiGet<Json[] | Json>(`${C}/whatsapp/templates`, { query: { refresh } }),
  whatsappContact: (phone: string) => apiGet<Json>(`${C}/whatsapp/contacts/{phone}`, { path: { phone } }),
  whatsappTest: (body: Json) => apiPost<Json>(`${C}/whatsapp/test`, { body }),
  whatsappSubmit: (body: Json) => apiPost<Json>(`${C}/whatsapp/templates/submit`, { body }),
  emailStatus: () => apiGet<Json>(`${C}/email/status`),

  providerStatus: (kind: "prod" | "b2b") => apiGet<Json>(kind === "b2b" ? `${C}/provider/status` : `${C}/bitrix/status`),
  acStatus: () => apiGet<Json>(`${C}/activecampaign/status`),
  acSetup: () => apiPost<Json>(`${C}/activecampaign/setup`),
  acContact: (email: string) => apiGet<{ contact: { id: string }; tags: string[] }>(`${C}/activecampaign/contacts`, { query: { email } }),

  forms: () => apiGet<Json[] | Json>(`${C}/forms`),
  formSubmissions: (query: Record<string, string | number | undefined>) => apiGet<Page<FormSubmission>>(`${C}/forms/submissions`, { query }),
  renotify: (submissionId: string) => apiPost<Json>(`${C}/forms/submissions/{submission_id}/notify`, { path: { submission_id: submissionId } }),

  webinar: (body: Json) => apiPost<Json>(`${C}/campaigns/webinar`, { body }),

  pages: (limit = 200) => apiGet<CompanyPage[] | Json>(`${C}/pages`, { query: { limit } }),
  pageCandidates: (kind: PageKind, q?: string) => apiGet<PageCandidates>(`${C}/pages/candidates`, { query: { kind, q } }),
  createPage: (bitrix_deal_id: number | null, kind: PageKind, extra: { company?: string; slug?: string } = {}) =>
    apiPost<Json>(`${C}/pages`, { body: { bitrix_deal_id, kind, ...extra } }),
  pageConfig: (hash: string) => apiGet<PageConfig>(`${C}/pages/{page_hash}/config`, { path: { page_hash: hash } }),
  savePageConfig: (hash: string, patch: PageConfigPatch) => apiPatch<PageConfig>(`${C}/pages/{page_hash}/config`, { path: { page_hash: hash }, body: patch }),
  resetPageForm: (hash: string, base_revision: number) => apiPost<PageConfig>(`${C}/pages/{page_hash}/form/reset`, { path: { page_hash: hash }, body: { base_revision } }),
  needsAnswers: (hash: string, pick?: NeedsPick | null) =>
    apiGet<NeedsAnswers>(`${C}/pages/{page_hash}/needs`, { path: { page_hash: hash }, query: pickQuery(pick) }),
  /** PDF / Excel / CSV of one version or draft (default: the latest version; the blank form when nobody started). */
  needsAnalytics: (hash: string, days = 30) => apiGet<NeedsAnalytics>(`${C}/pages/{page_hash}/analytics`, { path: { page_hash: hash }, query: { days } }),
  needsExport: async (hash: string, format: NeedsExportFormat, pick?: NeedsPick | null) => {
    const res = await apiRaw("GET", `${C}/pages/{page_hash}/needs/export`, { path: { page_hash: hash }, query: { format, ...pickQuery(pick) } });
    const name = /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") ?? "")?.[1];
    return { blob: await res.blob(), filename: name ?? `needs-${hash}.${format}` };
  },
  brands: () => apiGet<{ items: CompanyBrand[]; fonts: string[] }>(`${C}/brands`),
  brand: (id: string) => apiGet<CompanyBrand>(`${C}/brands/{brand_id}`, { path: { brand_id: id } }),
  saveBrand: (id: string, patch: BrandPatch) => apiPut<CompanyBrand>(`${C}/brands/{brand_id}`, { path: { brand_id: id }, body: patch }),
  uploadBrandLogo: (id: string, file: Blob) =>
    apiPut<CompanyBrand>(`${C}/brands/{brand_id}/logo`, { path: { brand_id: id }, body: file, headers: { "Content-Type": file.type || "application/octet-stream" } }),
  deleteBrandLogo: (id: string) => apiDelete<CompanyBrand>(`${C}/brands/{brand_id}/logo`, { path: { brand_id: id } }),
  needsTemplate: () => apiGet<NeedsTemplate>(`${C}/needs/template`),
  saveNeedsTemplate: (doc: NeedsDoc, base_revision: number) => apiPut<NeedsTemplate>(`${C}/needs/template`, { body: { doc, base_revision } }),
  resetNeedsTemplate: () => apiDelete<NeedsTemplate>(`${C}/needs/template`),
  revokePage: (hash: string) => apiPost<Json>(`${C}/pages/{page_hash}/revoke`, { path: { page_hash: hash } }),

  // marketing
  marketingStats: (range: Range) => apiGet<MarketingStats>(`${C}/marketing/stats`, { query: range }),
  contacts: (query: Record<string, string | number | undefined>) => apiGet<Page<Contact>>(`${C}/marketing/contacts`, { query }),
  contact: (email: string) => apiGet<Json>(`${C}/marketing/contact`, { query: { email } }),
  tags: () => apiGet<TagsOut>(`${C}/marketing/tags`),
  runs: (query: Record<string, string | number | undefined>) => apiGet<Page<Run>>(`${C}/marketing/runs/page`, { query }),
  cancelRun: (workflowId: string) => apiPost<Json>(`${C}/marketing/runs/{workflow_id}/cancel`, { path: { workflow_id: workflowId } }),
  automations: () => apiGet<Json>(`${C}/marketing/automations`),
  templates: () => apiGet<Json>(`${C}/marketing/templates`),
};

export const crmKeys = {
  all: ["crm"] as const,
  overview: (range: Range) => ["crm", "overview", range] as const,
  funnel: (range: Range) => ["crm", "funnel", range] as const,
  leadSeries: (range: Range, group: LeadGroup) => ["crm", "lead-series", range, group] as const,
  messages: (range: Range) => ["crm", "messages", range] as const,
  stageCounts: ["crm", "stage-counts"] as const,
  leads: ["crm", "leads"] as const,
  lead: (id: string) => ["crm", "lead", id] as const,
  journey: (id: string) => ["crm", "lead", id, "journey"] as const,
  deals: ["crm", "deals"] as const,
  steps: ["crm", "steps"] as const,
  inbound: ["crm", "inbound"] as const,
  stages: ["crm", "stages"] as const,
  bitrixRecord: (entity: string, id: string | number) => ["crm", "bitrix-record", entity, String(id)] as const,
  bitrixPipelines: ["crm", "bitrix-pipelines"] as const,
  bitrixStages: (kind: string, pipeline: string | null) => ["crm", "bitrix-stages", kind, pipeline ?? ""] as const,
  matrix: ["crm", "matrix"] as const,
  whatsappStatus: ["crm", "whatsapp", "status"] as const,
  whatsappTemplates: ["crm", "whatsapp", "templates"] as const,
  emailStatus: ["crm", "email-status"] as const,
  provider: ["crm", "provider"] as const,
  ac: ["crm", "ac"] as const,
  acContact: (email: string) => ["crm", "ac", "contact", email] as const,
  forms: ["crm", "forms"] as const,
  formSubmissions: ["crm", "form-submissions"] as const,
  pages: ["crm", "pages"] as const,
  pageCandidates: (kind: string, q: string) => ["crm", "page-candidates", kind, q] as const,
  pageConfig: (hash: string) => ["crm", "page-config", hash] as const,
  needsAnswers: (hash: string, pick?: NeedsPick | null) => ["crm", "needs-answers", hash, pick?.id ?? "latest"] as const,
  brands: ["crm", "brands"] as const,
  needsAnalytics: (hash: string, days = 30) => ["crm", "needs-analytics", hash, days] as const,
  needsTemplate: ["crm", "needs-template"] as const,
  leadFacets: ["crm", "lead-facets"] as const,
  marketingStats: (range: Range) => ["crm", "marketing-stats", range] as const,
  contacts: ["crm", "contacts"] as const,
  tags: ["crm", "tags"] as const,
  runs: ["crm", "runs"] as const,
  automations: ["crm", "automations"] as const,
  templates: ["crm", "templates"] as const,
};
