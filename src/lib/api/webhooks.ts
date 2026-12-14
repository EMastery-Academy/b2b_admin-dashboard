import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/client";

/**
 * Webhooks hub on b2b_backend (scopes `webhooks:read` / `webhooks:manage`): inbound receivers and
 * replay (`/admin/crm/inbound-*`), the outbox (`/admin/platform/outbox`) and outbound subscriptions
 * (`/admin/platform/webhooks`). The same operations are MCP tools (`webhooks_*`).
 */

export type InboundSource = {
  source: string;
  path: string;
  purpose: string;
  secret_set: boolean;
  secret_env: string;
  replayable: boolean;
  logged_as: string;
  last_24h: Record<string, number>;
  last_received_at: string | null;
};

export type OutboxRow = {
  outbox_id: number;
  event_name: string;
  event_key: string;
  subscriber: string;
  status: "pending" | "done" | "dead" | string;
  attempts: number;
  occurred_at: string;
  available_at: string;
  processed_at: string | null;
  last_error: string | null;
};

export type WebhookSubscription = {
  subscription_id: string;
  name: string;
  url: string;
  events: string[];
  active: boolean;
  secret_version: number;
  created_at: string | null;
  updated_at: string | null;
};

export type WebhookSubscriptionInput = { name: string; url: string; events: string[]; active?: boolean };

export type WebhookDelivery = {
  delivery_id: number;
  subscription_id: string;
  event_name: string;
  event_key: string;
  status: "done" | "failed" | string;
  attempts: number;
  response_status: number | null;
  error: string | null;
  duration_ms: number | null;
  updated_at: string;
};

export type WebhookEvents = { enabled: boolean; events: { name: string; description: string }[]; signature: string };

export type WebhookTestResult = { ok: boolean; response_status: number | null; error: string | null; duration_ms: number };

const W = "admin/platform/webhooks";

export const webhooks = {
  sources: () => apiGet<InboundSource[]>("admin/crm/inbound-sources"),
  replay: (id: string) =>
    apiPost<{ status: string }>("admin/crm/inbound-events/{event_id}/replay", { path: { event_id: id } }),
  outbox: (query: Record<string, string | number | undefined>) => apiGet<OutboxRow[]>("admin/platform/outbox", { query }),
  retry: (id: number) => apiPost<void>("admin/platform/outbox/{outbox_id}/retry", { path: { outbox_id: String(id) } }),
  events: () => apiGet<WebhookEvents>(`${W}/events`),
  list: () => apiGet<WebhookSubscription[]>(W),
  create: (body: WebhookSubscriptionInput) => apiPost<WebhookSubscription & { signing_secret: string }>(W, { body }),
  update: (id: string, body: Partial<WebhookSubscriptionInput>) =>
    apiPatch<WebhookSubscription>(`${W}/{subscription_id}`, { path: { subscription_id: id }, body }),
  rotate: (id: string) =>
    apiPost<WebhookSubscription & { signing_secret: string }>(`${W}/{subscription_id}/rotate`, { path: { subscription_id: id } }),
  test: (id: string) => apiPost<WebhookTestResult>(`${W}/{subscription_id}/test`, { path: { subscription_id: id } }),
  remove: (id: string) => apiDelete<void>(`${W}/{subscription_id}`, { path: { subscription_id: id } }),
  deliveries: (query: Record<string, string | number | undefined>) => apiGet<WebhookDelivery[]>(`${W}/deliveries`, { query }),
};

export const webhookKeys = {
  sources: ["webhooks", "sources"] as const,
  outbox: (status: string) => ["webhooks", "outbox", status] as const,
  events: ["webhooks", "events"] as const,
  list: ["webhooks", "list"] as const,
  deliveries: ["webhooks", "deliveries"] as const,
};
