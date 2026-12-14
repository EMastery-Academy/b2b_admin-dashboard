import { apiDelete, apiGet, apiPost } from "@/lib/api/client";

/**
 * AI access on b2b_backend (`/admin/ai/*`, scope `ai:use`): the MCP connector (`/mcp`) for Claude,
 * ChatGPT and other AI apps, personal access tokens, OAuth consent and connected apps.
 * B2C has its own in the B2C admin. Paths are listed in `endpoints.json` (`only: b2b`).
 */

export type AiConnection = {
  enabled: boolean;
  connector_url: string;
  resource_metadata_url: string | null;
  oauth_enabled: boolean;
  offered_scopes: string[];
  capabilities: string[];
  capability_labels: Record<string, string>;
  groups: string[];
  can_full_access: boolean;
  can_never_expire: boolean;
};

export type AiToken = {
  token_id: string;
  name: string;
  token_prefix: string;
  scopes: string[];
  capabilities: string[];
  groups: string[];
  full_access: boolean;
  never_expires: boolean;
  expires_at: string | null;
  last_used_at: string | null;
  last_client: string | null;
  status: "active" | "expired" | "revoked" | string;
  created_at: string;
};

export type AiTokenInput = {
  name: string;
  scopes: string[];
  capabilities: string[];
  groups: string[];
  days: number | null;
  never_expires: boolean;
  full_access: boolean;
};

export type AiGrant = {
  grant_id: string;
  client_id: string;
  client_name: string | null;
  scopes: string[];
  capabilities: string[];
  groups: string[];
  full_access: boolean;
  never_expires: boolean;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

export type AiOAuthRequest = {
  request_id: string;
  client_id: string;
  client_name: string;
  client_uri: string | null;
  source: string;
  redirect_host: string;
  redirect_kind: "web" | "loopback" | "app" | string;
  verified: boolean;
  requested_scopes: string[];
  offered_scopes: string[];
  already_connected: boolean;
  expires_at: string;
  resource_key: string;
  resource_name: string;
  resource_url: string;
  offered_capabilities: string[];
  offered_groups: string[];
  can_full_access: boolean;
  can_never_expire: boolean;
  capability_labels: Record<string, string>;
};

export type AiOAuthApproval = {
  scopes: string[];
  capabilities: string[];
  groups: string[];
  full_access: boolean;
  never_expires: boolean;
};

const A = "admin/ai";

export const ai = {
  connection: () => apiGet<AiConnection>(`${A}/connection`),
  tokens: () => apiGet<AiToken[]>(`${A}/tokens`),
  createToken: (body: AiTokenInput) => apiPost<AiToken & { secret: string }>(`${A}/tokens`, { body }),
  revokeToken: (id: string) => apiDelete<AiToken>(`${A}/tokens/{token_id}`, { path: { token_id: id } }),
  grants: () => apiGet<AiGrant[]>(`${A}/oauth/grants`),
  revokeGrant: (id: string) => apiDelete<AiGrant>(`${A}/oauth/grants/{grant_id}`, { path: { grant_id: id } }),
  request: (id: string) => apiGet<AiOAuthRequest>(`${A}/oauth/requests/{request_id}`, { path: { request_id: id } }),
  approve: (id: string, body: AiOAuthApproval) =>
    apiPost<{ redirect_to: string }>(`${A}/oauth/requests/{request_id}/approve`, { path: { request_id: id }, body }),
  deny: (id: string) => apiPost<{ redirect_to: string }>(`${A}/oauth/requests/{request_id}/deny`, { path: { request_id: id } }),
};

export const aiKeys = {
  connection: ["ai", "connection"] as const,
  tokens: ["ai", "tokens"] as const,
  grants: ["ai", "grants"] as const,
  request: (id: string) => ["ai", "request", id] as const,
};
