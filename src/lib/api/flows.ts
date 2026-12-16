import { apiGet, apiPost, apiPut } from "@/lib/api/client";

/**
 * Custom flows (`/admin/crm/flows`): the visual automation builder, identical on newwebsitebackend
 * (crm) and b2b_backend (marketing). Paths are listed in `endpoints.json`.
 */

export type NodeKind =
  | "trigger"
  | "send_email"
  | "rep_task"
  | "add_tag"
  | "comment"
  | "whatsapp"
  | "wait"
  | "wait_event"
  | "condition"
  | "split"
  | "exit"
  | "crm_move"
  | "crm_update"
  // Sales journeys only (lib/api/journeys.ts):
  | "task"
  | "move_status"
  | "start_nurture"
  | "wait_meeting";

export type FlowNode = { id: string; type: NodeKind; props: Record<string, unknown>; position: { x: number; y: number } };
export type FlowEdge = { id: string; source: string; target: string; handle: string };
export type FlowGraph = { schema_version: 1; nodes: FlowNode[]; edges: FlowEdge[] };

export type Issue = { level: "error" | "warning"; code: string; message: string; node?: string; edge?: string };
export type FlowStatus = "draft" | "published" | "paused" | "archived";

export type FlowSummary = {
  flow_id: string;
  name: string;
  description: string | null;
  status: FlowStatus;
  draft_revision: number;
  published_version: number | null;
  published_at: string | null;
  published_by: string | null;
  daily_cap: number;
  source_builtin: string | null;
  updated_by: string | null;
  updated_at: string | null;
  created_at: string | null;
  runs_total: number;
  runs_active: number;
};

export type FlowDetail = FlowSummary & { draft: FlowGraph; published: FlowGraph | null; has_changes: boolean; issues: Issue[] };

export type NodeTypeInfo = { type: NodeKind; group: "trigger" | "action" | "control" | "logic"; handles: string[]; label: { ar: string; en: string } };

export type FlowCatalog = {
  node_types: NodeTypeInfo[];
  trigger_on: string[];
  wait_on: string[];
  events: string[];
  signals: string[];
  rep_tasks: { key: string; title: string }[];
  condition_checks: string[];
  units: string[];
  reserved_tag_prefixes: string[];
  limits: { nodes: number; edges: number; wait_days: number; event_timeout_days: number };
  emails: { key: string; source: "studio" | "copy"; subject: string | null }[];
  whatsapp: { key: string; category: string }[];
  stage_format?: string;
  crm_update_fields?: string[];
};

export type BuiltinFlow = { key: string; title: string; then: string | null; graph: FlowGraph };
export type FlowVersion = { flow_id: string; version: number; published_by: string | null; published_at: string | null; note: string | null };
export type SimEvent = { on: "event" | "tag_added" | "signal"; value: string; after_hours: number };
export type SimStep = { node: string; type: NodeKind; at_hours: number; detail?: string };
export type SimResult = { ok: boolean; ended: string; hours: number | null; steps: SimStep[]; issues: Issue[] };
export type FlowRun = {
  workflow_id: string;
  automation: string;
  email_key: string;
  email?: string | null;
  company?: string | null;
  lead_id: string | null;
  status: string;
  current_step: string | null;
  detail: string | null;
  started_at: string;
  updated_at: string;
};

const F = "admin/crm/flows";
const id = (flow_id: string) => ({ path: { flow_id } });

export const flowsApi = {
  catalog: () => apiGet<FlowCatalog>(`${F}/catalog`),
  builtin: () => apiGet<BuiltinFlow[]>(`${F}/builtin`),
  list: (includeArchived = false) => apiGet<FlowSummary[]>(F, { query: { include_archived: includeArchived } }),
  create: (body: { name: string; description?: string | null; from_builtin?: string | null; from_flow?: string | null }) =>
    apiPost<{ flow_id: string }>(F, { body }),
  get: (flowId: string) => apiGet<FlowDetail>(`${F}/{flow_id}`, id(flowId)),
  saveDraft: (flowId: string, body: { graph: FlowGraph; base_revision: number; name?: string; description?: string | null; daily_cap?: number }) =>
    apiPut<{ draft_revision: number; issues: Issue[] }>(`${F}/{flow_id}/draft`, { ...id(flowId), body }),
  publish: (flowId: string, base_revision: number, note?: string) =>
    apiPost<{ published_version: number }>(`${F}/{flow_id}/publish`, { ...id(flowId), body: { base_revision, note: note || null } }),
  setStatus: (flowId: string, status: "published" | "paused" | "archived") =>
    apiPost<{ status: FlowStatus }>(`${F}/{flow_id}/status`, { ...id(flowId), body: { status } }),
  versions: (flowId: string) => apiGet<FlowVersion[]>(`${F}/{flow_id}/versions`, id(flowId)),
  version: (flowId: string, version: number) =>
    apiGet<{ flow_id: string; version: number; graph: FlowGraph }>(`${F}/{flow_id}/versions/{version}`, { path: { flow_id: flowId, version } }),
  restore: (flowId: string, version: number, base_revision: number) =>
    apiPost<{ draft_revision: number; issues: Issue[] }>(`${F}/{flow_id}/restore/{version}`, { path: { flow_id: flowId, version }, body: { base_revision } }),
  simulate: (flowId: string, body: { graph?: FlowGraph; tags?: string[]; intent?: number; is_lead?: boolean; events?: SimEvent[] }) =>
    apiPost<SimResult>(`${F}/{flow_id}/simulate`, { ...id(flowId), body }),
  runs: (flowId: string, status?: string) => apiGet<FlowRun[]>(`${F}/{flow_id}/runs`, { ...id(flowId), query: { status, limit: 200 } }),
};

export const flowKeys = {
  catalog: ["flows", "catalog"] as const,
  builtin: ["flows", "builtin"] as const,
  list: (archived: boolean) => ["flows", "list", archived] as const,
  detail: (flowId: string) => ["flows", "detail", flowId] as const,
  versions: (flowId: string) => ["flows", "versions", flowId] as const,
  runs: (flowId: string) => ["flows", "runs", flowId] as const,
};
