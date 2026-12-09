import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/client";

/**
 * Team accounts on b2b_backend (`/admin/identity/*`, scope `identity:admin`; the audit log also
 * opens with `audit:read`). The B2C backend has no equivalent here: its admins live in the B2C admin.
 */

export type TeamUser = {
  admin_user_id: string;
  email: string;
  full_name: string | null;
  status: "active" | "disabled" | string;
  scopes: string[];
};

export type ApiKey = {
  api_key_id: string;
  name: string;
  prefix: string;
  scopes: string[];
  created_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
};

export type AuditEntry = {
  audit_id: number;
  occurred_at: string;
  actor_kind: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before_json: string | null;
  after_json: string | null;
};

export type UserChanges = Partial<{ full_name: string | null; status: string; scopes: string[]; password: string }>;

const I = "admin/identity";

export const team = {
  scopes: () => apiGet<string[]>(`${I}/scopes`),
  users: () => apiGet<TeamUser[]>(`${I}/users`),
  createUser: (body: { email: string; full_name: string | null; password: string; scopes: string[] }) =>
    apiPost<TeamUser>(`${I}/users`, { body }),
  updateUser: (id: string, body: UserChanges) => apiPatch<TeamUser>(`${I}/users/{admin_user_id}`, { path: { admin_user_id: id }, body }),
  apiKeys: () => apiGet<ApiKey[]>(`${I}/api-keys`),
  createApiKey: (body: { name: string; scopes: string[] }) => apiPost<ApiKey & { key: string }>(`${I}/api-keys`, { body }),
  revokeApiKey: (id: string) => apiDelete<void>(`${I}/api-keys/{api_key_id}`, { path: { api_key_id: id } }),
  audit: (limit = 200) => apiGet<AuditEntry[]>(`${I}/audit`, { query: { limit } }),
};

export const teamKeys = {
  scopes: ["team", "scopes"] as const,
  users: ["team", "users"] as const,
  apiKeys: ["team", "api-keys"] as const,
  audit: ["team", "audit"] as const,
};
