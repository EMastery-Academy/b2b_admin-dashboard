import type { BackendKind } from "./index";

/**
 * What the UI checks. Each capability lists the scopes that grant it on each backend; any one is
 * enough. Hiding a page is not authorization: the API enforces every scope.
 */
export type Capability =
  | "overview.view"
  | "pipeline.view"
  | "pipeline.act"
  | "pages.view"
  | "pages.manage"
  | "assessments.view"
  | "assessments.manage"
  | "contacts.view"
  | "emails.view"
  | "emails.edit"
  | "emails.publish"
  | "flows.view"
  | "flows.edit"
  | "flows.publish"
  | "campaigns.send"
  | "forms.view"
  | "messaging.view"
  | "messaging.manage"
  | "integrations.view"
  | "integrations.manage"
  | "site.view"
  | "site.edit"
  | "settings.view"
  | "settings.edit"
  | "catalog.view"
  | "catalog.edit"
  | "team.manage"
  | "audit.view"
  | "ai.use"
  | "webhooks.view"
  | "webhooks.manage"
  | "stages.edit"
  | "meetings.view"
  | "meetings.manage"
  | "journeys.view"
  | "journeys.edit";

const MKT_R = ["admin:marketing:read", "admin:marketing:write"];
const MKT_W = ["admin:marketing:write"];

const MATRIX: Record<Capability, Record<BackendKind, string[]>> = {
  "overview.view": { prod: MKT_R, b2b: ["sales:read", "marketing:read"] },
  "pipeline.view": { prod: MKT_R, b2b: ["sales:read"] },
  "pipeline.act": { prod: MKT_W, b2b: ["sales:write"] },
  "pages.view": { prod: MKT_R, b2b: ["sales:read"] },
  "pages.manage": { prod: MKT_W, b2b: ["sales:write"] },
  // Site assessments and their answers: b2b_backend only.
  "assessments.view": { prod: [], b2b: ["sales:read", "sales:write"] },
  "assessments.manage": { prod: [], b2b: ["sales:write"] },
  "contacts.view": { prod: MKT_R, b2b: ["marketing:read"] },
  "emails.view": { prod: MKT_R, b2b: ["marketing:read", "marketing:write", "content:read", "messaging:read", "messaging:write"] },
  "emails.edit": { prod: MKT_W, b2b: ["marketing:write", "content:write", "messaging:write"] },
  "emails.publish": { prod: MKT_W, b2b: ["marketing:write", "content:publish", "messaging:write"] },
  "flows.view": { prod: MKT_R, b2b: ["marketing:read", "sales:read"] },
  "flows.edit": { prod: MKT_W, b2b: ["marketing:write"] },
  "flows.publish": { prod: MKT_W, b2b: ["marketing:write"] },
  "campaigns.send": { prod: MKT_W, b2b: ["sales:write", "campaigns:send"] },
  "forms.view": { prod: MKT_R, b2b: ["sales:read"] },
  "messaging.view": { prod: MKT_R, b2b: ["sales:read", "messaging:read"] },
  "messaging.manage": { prod: MKT_W, b2b: ["sales:write", "messaging:write"] },
  "integrations.view": { prod: MKT_R, b2b: ["integrations:read", "sales:read", "marketing:read"] },
  "integrations.manage": { prod: MKT_W, b2b: ["integrations:admin", "sales:write", "marketing:write"] },
  "site.view": { prod: MKT_R, b2b: ["marketing:read", "marketing:write"] },
  "site.edit": { prod: MKT_W, b2b: ["marketing:write"] },
  "settings.view": { prod: ["admin:settings:read", "admin:settings:write"], b2b: ["integrations:read", "integrations:admin"] },
  "settings.edit": { prod: ["admin:settings:write"], b2b: ["integrations:admin"] },
  "catalog.view": { prod: MKT_R, b2b: ["catalog:read"] },
  "catalog.edit": { prod: MKT_W, b2b: ["catalog:write"] },
  "team.manage": { prod: [], b2b: ["identity:admin"] },
  "audit.view": { prod: ["admin:audit:read"], b2b: ["audit:read", "identity:admin"] },
  // AI access (MCP connectors and tokens) exists on b2b_backend only; B2C has its own in the B2C admin.
  "ai.use": { prod: [], b2b: ["ai:use"] },
  // Webhooks hub (receivers, replay, outbox, outbound subscriptions): b2b_backend only.
  "webhooks.view": { prod: [], b2b: ["webhooks:read", "webhooks:manage"] },
  "webhooks.manage": { prod: [], b2b: ["webhooks:manage"] },
  // Adding/renaming/deleting Bitrix stages and pipelines: b2b_backend only, integrations:admin.
  "stages.edit": { prod: [], b2b: ["integrations:admin"] },
  // Google Meet scheduling: b2b_backend only.
  "meetings.view": { prod: [], b2b: ["sales:read", "sales:write"] },
  "meetings.manage": { prod: [], b2b: ["sales:write"] },
  // The editable sales journeys: b2b_backend only.
  "journeys.view": { prod: [], b2b: ["sales:read", "sales:write"] },
  "journeys.edit": { prod: [], b2b: ["sales:write"] },
};

/** `*` grants all; `area:*` (or `admin:area:*`) grants every action of that area; otherwise exact. */
export function grants(scopes: readonly string[], required: string): boolean {
  return scopes.some((grant) => {
    if (grant === "*" || grant === required) return true;
    if (!grant.endsWith(":*")) return false;
    return required.startsWith(grant.slice(0, -1));
  });
}

export function can(kind: BackendKind, scopes: readonly string[] | undefined, capability: Capability): boolean {
  if (!scopes?.length) return false;
  return MATRIX[capability][kind].some((required) => grants(scopes, required));
}
