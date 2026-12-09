import { apiDelete, apiGet, apiPut } from "@/lib/api/client";

/**
 * Runtime settings (`/admin/settings/integrations`, non-secret values only from this dashboard) and
 * the landing's site config (`/admin/crm/site-config`). Same paths on both backends.
 */

export type SettingEntry = {
  key: string;
  field: string;
  group: string;
  label: string;
  kind: "string" | "int" | "float" | "decimal" | "bool" | "list" | "datetime" | "url" | "email" | "enum";
  secret: boolean;
  applies: "live" | "restart";
  worker_restart?: boolean;
  danger?: string | null;
  deprecated?: boolean;
  choices: string[];
  hint: string;
  value: unknown;
  is_set: boolean;
  source: "admin" | "env" | "default";
  default: unknown;
  updated_at: string | null;
  updated_by_email: string | null;
  pending_restart?: boolean;
  invalid_reason?: string | null;
};

export type SettingGroup = { id: string; label: { ar: string; en: string }; description: { ar: string; en: string }; entries: SettingEntry[] };
export type SettingsOverview = { groups: SettingGroup[]; store: { enabled: boolean; db: string; error?: string | null; invalid?: Record<string, string> } };

const S = "admin/settings/integrations";

export const settings = {
  overview: () => apiGet<SettingsOverview>(S),
  update: (values: Record<string, unknown>) => apiPut<{ updated: string[]; restart_required: string[] }>(S, { body: { values } }),
  revert: (key: string) => apiDelete<void>(`${S}/{key}`, { path: { key } }),
};

// ------------------------------------------------------------------ site config

export type SitePixels = { meta: string[]; gtag: string[]; ac_account_id: string | null };
export type SiteSection = { key: string; visible: boolean };
export type SiteConfig = { pixels: SitePixels | null; sections: SiteSection[] | null };
export type SiteConfigOut = {
  config: SiteConfig | null;
  revision: number;
  updated_by: string | null;
  updated_at: string | null;
  sections: { key: string; label: string; default_visible: boolean }[];
};

const C = "admin/crm/site-config";

export const siteConfig = {
  get: () => apiGet<SiteConfigOut>(C),
  save: (config: SiteConfig, base_revision: number) => apiPut<{ revision: number }>(C, { body: { config, base_revision } }),
};

export const settingsKeys = {
  overview: ["settings", "overview"] as const,
  site: ["settings", "site"] as const,
};
