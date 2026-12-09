import { apiGet, apiPost } from "@/lib/api/client";

/**
 * Which backend is behind the `/api` door, and how to talk to its identity API.
 *
 * - `prod`: newwebsitebackend. B2C admin accounts, scopes `admin:<area>:<action>`; the CRM admin
 *   endpoints all sit behind `admin:marketing:*`, integrations behind `admin:settings:*`.
 * - `b2b`: b2b_backend. Own identity module, scopes `<area>:<action>` split per module.
 *
 * Everything else (`/admin/crm/*`, `/admin/b2b/*`) has the same paths in both: see the plan's
 * dual-backend rule and `npm run api:parity`.
 */
export type BackendKind = "prod" | "b2b";

export type AdminProfile = {
  admin_user_id: string;
  email: string;
  full_name: string | null;
  status: string;
  scopes: string[];
};

let kindPromise: Promise<BackendKind> | null = null;
let resolvedKind: BackendKind = "prod";

export function loadBackendKind(): Promise<BackendKind> {
  kindPromise ??= fetch("/api/__dashboard", { credentials: "same-origin" })
    .then((response) => (response.ok ? (response.json() as Promise<{ backend?: string }>) : {}))
    .then((body: { backend?: string }) => (resolvedKind = body.backend === "b2b" ? "b2b" : "prod"))
    .catch(() => resolvedKind);
  return kindPromise;
}

/** The kind once `loadBackendKind()` resolved (the auth bootstrap awaits it first). */
export function backendKind(): BackendKind {
  return resolvedKind;
}

const AUTH_PATHS = {
  prod: { login: "admin/auth/login", refresh: "admin/auth/refresh", logout: "admin/auth/logout", me: "admin/me" },
  b2b: { login: "identity/login", refresh: "identity/refresh", logout: "identity/logout", me: "identity/me" },
} as const;

function pick(profile: AdminProfile): AdminProfile {
  return {
    admin_user_id: String(profile.admin_user_id),
    email: profile.email,
    full_name: profile.full_name ?? null,
    status: profile.status,
    scopes: profile.scopes ?? [],
  };
}

export async function login(email: string, password: string): Promise<AdminProfile> {
  const kind = await loadBackendKind();
  await apiPost(AUTH_PATHS[kind].login, { body: { email, password } });
  return me();
}

export async function refresh(): Promise<void> {
  const kind = await loadBackendKind();
  // prod reads the refresh cookie itself; the b2b door fills the body from its cookie.
  await apiPost(AUTH_PATHS[kind].refresh, { body: {} });
}

export async function logout(): Promise<void> {
  const kind = await loadBackendKind();
  await apiPost(AUTH_PATHS[kind].logout, { body: {} });
}

export async function me(): Promise<AdminProfile> {
  const kind = await loadBackendKind();
  return pick(await apiGet<AdminProfile>(AUTH_PATHS[kind].me));
}
