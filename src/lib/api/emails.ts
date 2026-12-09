import { apiGet, apiPost, apiPut } from "@/lib/api/client";

/**
 * Email studio (`/admin/crm/emails`): every customer email as a block document, identical on
 * newwebsitebackend (crm) and b2b_backend (messaging). Paths are listed in `endpoints.json`.
 */

export type EmailKind = "journey" | "nurture" | "marketing" | "internal";
export type EmailState = "code" | "draft" | "published" | "changed";
export type EmailSource = "code" | "copy" | "studio";
export type Sample = "lead" | "deal";

export type Block = { type: string; when?: string; unless?: string } & Record<string, unknown>;

export type EmailMeta = {
  subject: string;
  preheader?: string;
  eyebrow?: string;
  heading?: string;
  subheading?: string;
  hero?: { chip?: string; title: string; lines?: string[] };
};

export type EmailTheme = { accent?: string; header?: "logo" | "none" };

export type EmailDoc = { schema_version: 1; meta: EmailMeta; theme: EmailTheme; blocks: Block[] };

export type Variable = { label: string; sample: string };

export type EmailLibraryItem = {
  template_key: string;
  kind: EmailKind;
  subject: string | null;
  state: EmailState;
  source: EmailSource;
  draft_revision: number;
  published_version: number | null;
  published_at: string | null;
  published_by: string | null;
  updated_by: string | null;
  updated_at: string | null;
  used_by: string[];
};

export type EmailLibrary = { items: EmailLibraryItem[]; variables: Record<string, Variable>; block_types: string[] };

export type EmailDetail = {
  template_key: string;
  kind: EmailKind;
  draft: EmailDoc;
  draft_revision: number;
  published: EmailDoc | null;
  published_version: number | null;
  published_at: string | null;
  published_by: string | null;
  updated_by: string | null;
  updated_at: string | null;
  seeded_from: "studio" | "code" | "copy" | "blank";
  tags_used: string[];
  video_slots: string[];
  link_names: string[];
  used_by: string[];
};

export type EmailVersion = { version: number; published_by: string | null; published_at: string; note: string | null };
export type Preview = { subject: string; preheader: string | null; html: string; text: string };

const E = "admin/crm/emails";
const key = (template_key: string) => ({ path: { template_key } });

export const emails = {
  library: () => apiGet<EmailLibrary>(E),
  get: (k: string) => apiGet<EmailDetail>(`${E}/{template_key}`, key(k)),
  saveDraft: (k: string, document: EmailDoc, base_revision: number) =>
    apiPut<{ template_key: string; draft_revision: number }>(`${E}/{template_key}/draft`, { ...key(k), body: { document, base_revision } }),
  publish: (k: string, base_revision: number, note?: string) =>
    apiPost<{ template_key: string; published_version: number }>(`${E}/{template_key}/publish`, { ...key(k), body: { base_revision, note: note || null } }),
  unpublish: (k: string) => apiPost<{ unpublished: boolean }>(`${E}/{template_key}/unpublish`, key(k)),
  versions: (k: string) => apiGet<EmailVersion[]>(`${E}/{template_key}/versions`, key(k)),
  version: (k: string, version: number) =>
    apiGet<{ document: EmailDoc }>(`${E}/{template_key}/versions/{version}`, { path: { template_key: k, version } }),
  code: (k: string) => apiGet<{ document: EmailDoc; seeded_from: string }>(`${E}/{template_key}/code`, key(k)),
  preview: (k: string, document: EmailDoc, sample: Sample) => apiPost<Preview>(`${E}/{template_key}/preview`, { ...key(k), body: { document, sample } }),
  test: (k: string, body: { document?: EmailDoc; sample: Sample; to?: string }) =>
    apiPost<{ sent_to: string; message_id: string | null }>(`${E}/{template_key}/test`, { ...key(k), body }),
};

export const emailKeys = {
  library: ["emails", "library"] as const,
  detail: (k: string) => ["emails", "detail", k] as const,
  versions: (k: string) => ["emails", "versions", k] as const,
};
