import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/client";

/** Staff-scheduled Google Meet meetings (`/admin/crm/meetings`, b2b_backend only). */

export type MeetingEntity = "lead" | "deal";
export type MeetingStatus = "scheduled" | "done" | "cancelled" | "failed";

export type Meeting = {
  meeting_id: string;
  entity: MeetingEntity;
  bitrix_id: number;
  lead_id: string | null;
  customer_name: string | null;
  company: string | null;
  host_user_id: number;
  start_at: string;
  duration_minutes: number;
  title: string;
  agenda: string | null;
  guests: string[];
  event_url: string | null;
  meet_link: string | null;
  status: MeetingStatus;
  source: "dashboard" | "bitrix" | "ai";
  crm_synced: boolean;
  last_error: string | null;
  revision: number;
  created_by: string | null;
};

export type MeetingHost = {
  crm_user_id: number;
  name: string | null;
  email: string | null;
  google_email: string | null;
  status: "connected" | "reconnect_needed" | "not_connected";
  connected_at: string | null;
  fallback: boolean;
};
export type GoogleHosts = { ready: boolean; problem: string | null; redirect_uri: string; hosts: MeetingHost[] };

export type Slot = { start: string; end: string; free: boolean };
export type Availability = { host_user_id: number; date: string; duration_minutes: number; working_day: boolean; slots: Slot[] };

export type MeetingInput = {
  start: string;
  duration_minutes: number;
  host_user_id: number | null;
  title: string | null;
  agenda: string | null;
  guests: string[];
  force: boolean;
};

export type MeetingFilters = { start?: string; end?: string; status?: MeetingStatus; host_user_id?: number; lead_id?: string };

const M = "admin/crm/meetings";
const G = "admin/integrations/google";

export const meetingKeys = {
  all: ["meetings"] as const,
  list: (filters: MeetingFilters) => ["meetings", "list", filters] as const,
  availability: (host: number, date: string, duration: number) => ["meetings", "availability", host, date, duration] as const,
  hosts: ["meetings", "hosts"] as const,
};

export const meetings = {
  list: (filters: MeetingFilters) => apiGet<Meeting[]>(M, { query: filters }),
  availability: (host: number, date: string, duration: number) =>
    apiGet<Availability>(`${M}/availability`, { query: { host_user_id: host, date, duration_minutes: duration } }),
  schedule: (entity: MeetingEntity, bitrixId: number, input: MeetingInput) =>
    apiPost<Meeting>(M, { body: { entity, bitrix_id: bitrixId, ...input } }),
  reschedule: (id: string, revision: number, input: MeetingInput) =>
    apiPatch<Meeting>(`${M}/{meeting_id}`, { path: { meeting_id: id }, body: { revision, ...input } }),
  cancel: (id: string, notify: boolean) => apiPost<Meeting>(`${M}/{meeting_id}/cancel`, { path: { meeting_id: id }, body: { notify } }),
  hosts: () => apiGet<GoogleHosts>(`${G}/accounts`),
  connect: (crmUserId: number) => apiPost<{ url: string }>(`${G}/connect`, { body: { crm_user_id: crmUserId } }),
  disconnect: (crmUserId: number) => apiDelete<void>(`${G}/accounts/{crm_user_id}`, { path: { crm_user_id: crmUserId } }),
};

/** The backend's `detail.code` of a failed meeting call, e.g. `host_busy`. */
export function meetingErrorCode(error: unknown): string | null {
  const detail = error instanceof ApiError ? error.details.detail : null;
  return detail && typeof detail === "object" && "code" in detail ? String((detail as { code: unknown }).code) : null;
}
