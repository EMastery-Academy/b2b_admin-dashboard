import { apiGet, apiPost, apiPut } from "@/lib/api/client";
import type { FlowGraph, Issue, NodeKind, SimResult } from "@/lib/api/flows";

/** The editable sales journeys (`/admin/crm/journeys`, b2b_backend only): same draft/publish contract as the flows. */

type Text = { ar: string; en: string };

export type JourneySummary = {
  key: string;
  title: Text;
  starts: Text;
  stops: Text;
  once_tag: string | null;
  palette: NodeKind[];
  checks: string[];
  moves: string[];
  has_meeting: boolean;
  enabled: boolean;
  customized: boolean;
  published_version: number | null;
  published_at: string | null;
  published_by: string | null;
  draft_revision: number;
  has_changes: boolean;
  messages: number;
  runs_total: number;
  runs_active: number;
};
export type JourneyDetail = JourneySummary & { draft: FlowGraph; published: FlowGraph; issues: Issue[] };

export type JourneyCatalog = {
  tags: string[];
  check_tags: string[];
  text_variables: string[];
  units: string[];
  limits: { nodes: number; edges: number; wait_days: number };
  emails: { key: string; marketing: boolean }[];
  whatsapp: { key: string; params: string[]; text: string | null }[];
};

export type JourneyVersion = { version: number; note: string | null; published_by: string | null; published_at: string | null };
export type JourneyRun = {
  workflow_id: string;
  version: number;
  status: string;
  current_node: string | null;
  next_run_at: string | null;
  detail: string | null;
  started_at: string;
  updated_at: string;
  lead_id: string | null;
  bitrix_deal_id: number | null;
  full_name: string | null;
  company: string | null;
};
export type JourneySample = { graph?: FlowGraph; moved?: boolean; level?: number; is_deal?: boolean; meeting_in_hours?: number; tags?: string[] };

const J = "admin/crm/journeys";
const at = (key: string) => ({ path: { key } });

export const journeysApi = {
  list: () => apiGet<{ active: boolean; journeys: JourneySummary[] }>(J),
  catalog: () => apiGet<JourneyCatalog>(`${J}/catalog`),
  get: (key: string) => apiGet<JourneyDetail>(`${J}/{key}`, at(key)),
  saveDraft: (key: string, graph: FlowGraph, base_revision: number) =>
    apiPut<{ draft_revision: number; issues: Issue[] }>(`${J}/{key}/draft`, { ...at(key), body: { graph, base_revision } }),
  publish: (key: string, base_revision: number, note?: string) =>
    apiPost<{ published_version: number }>(`${J}/{key}/publish`, { ...at(key), body: { base_revision, note: note || null } }),
  reset: (key: string, base_revision: number) => apiPost<JourneyDetail>(`${J}/{key}/reset`, { ...at(key), body: { base_revision } }),
  setEnabled: (key: string, enabled: boolean) => apiPost<{ enabled: boolean }>(`${J}/{key}/enabled`, { ...at(key), body: { enabled } }),
  versions: (key: string) => apiGet<JourneyVersion[]>(`${J}/{key}/versions`, at(key)),
  restore: (key: string, version: number, base_revision: number) =>
    apiPost<{ draft_revision: number; issues: Issue[] }>(`${J}/{key}/restore/{version}`, { path: { key, version }, body: { base_revision } }),
  simulate: (key: string, body: JourneySample) => apiPost<SimResult>(`${J}/{key}/simulate`, { ...at(key), body }),
  runs: (key: string) => apiGet<JourneyRun[]>(`${J}/{key}/runs`, at(key)),
};

export const journeyKeys = {
  all: ["journeys"] as const,
  list: ["journeys", "list"] as const,
  catalog: ["journeys", "catalog"] as const,
  detail: (key: string) => ["journeys", "detail", key] as const,
  versions: (key: string) => ["journeys", "versions", key] as const,
  runs: (key: string) => ["journeys", "runs", key] as const,
};
