/**
 * Same-origin door from the dashboard to the B2B admin API.
 *
 * The SPA only ever calls `/api/*` on its own origin. This module forwards those calls to
 * `BACKEND_TARGET`, so the browser never talks to the backend directly and never holds a token:
 *
 * - `BACKEND_KIND=prod` (newwebsitebackend): the backend sets its own httpOnly admin cookies
 *   (`b2c_admin_*`) on login/refresh; we just pass requests and `Set-Cookie` through.
 * - `BACKEND_KIND=b2b` (b2b_backend): the identity API speaks bearer tokens only. We keep the
 *   access and refresh tokens in httpOnly cookies here, add `Authorization` to every forwarded
 *   request, and strip the tokens from login/refresh responses.
 *
 * `GET /api/__dashboard` answers which backend is behind the door, so switching at cutover is a
 * Pages variable change, not a rebuild. Shared by `functions/api/[[path]].ts` and the Vite dev server.
 */

export type BackendKind = "prod" | "b2b";

export type ProxyEnv = {
  BACKEND_TARGET?: string;
  BACKEND_KIND?: string;
};

const ACCESS_COOKIE = "mb2b_at";
const REFRESH_COOKIE = "mb2b_rt";
const IDENTITY_PREFIX = "/api/v1/identity/";

/** Request headers never forwarded upstream. */
const DROP_REQUEST_HEADERS = ["host", "content-length", "cf-connecting-ip", "x-forwarded-host"];

export function backendKind(env: ProxyEnv): BackendKind {
  return env.BACKEND_KIND === "b2b" ? "b2b" : "prod";
}

function targetOf(env: ProxyEnv): URL | null {
  if (!env.BACKEND_TARGET) return null;
  try {
    const url = new URL(env.BACKEND_TARGET);
    url.search = "";
    url.hash = "";
    return ["http:", "https:"].includes(url.protocol) && url.hostname ? url : null;
  } catch {
    return null;
  }
}

function json(status: number, body: unknown, headers: HeadersInit = {}): Response {
  const response = new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
  for (const [name, value] of new Headers(headers)) response.headers.append(name, value);
  return response;
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function cookie(name: string, value: string, path: string, maxAge: number, secure: boolean): string {
  const attrs = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, `Max-Age=${Math.max(0, Math.floor(maxAge))}`, "HttpOnly", "SameSite=Strict"];
  if (secure) attrs.push("Secure");
  return attrs.join("; ");
}

function secondsUntil(iso: unknown, fallback: number): number {
  if (typeof iso !== "string") return fallback;
  const ms = Date.parse(iso) - Date.now();
  return Number.isFinite(ms) ? ms / 1000 : fallback;
}

type TokenBody = { access_token?: string; refresh_token?: string; expires_at?: string; refresh_expires_at?: string };

function tokenCookies(tokens: TokenBody, secure: boolean): string[] {
  if (!tokens.access_token || !tokens.refresh_token) return [];
  return [
    cookie(ACCESS_COOKIE, tokens.access_token, "/api", secondsUntil(tokens.expires_at, 900), secure),
    cookie(REFRESH_COOKIE, tokens.refresh_token, IDENTITY_PREFIX, secondsUntil(tokens.refresh_expires_at, 7 * 86400), secure),
  ];
}

function clearCookies(secure: boolean): string[] {
  return [cookie(ACCESS_COOKIE, "", "/api", 0, secure), cookie(REFRESH_COOKIE, "", IDENTITY_PREFIX, 0, secure)];
}

async function forward(request: Request, target: URL, init: { body?: BodyInit | null; headers?: Headers } = {}): Promise<Response> {
  const clientUrl = new URL(request.url);
  // BACKEND_TARGET may carry a path prefix (b2b_backend answers on api.v3 under /_b2b).
  const base = target.pathname.replace(/\/+$/, "");
  const upstreamUrl = new URL(base + clientUrl.pathname + clientUrl.search, target.origin);
  const headers = init.headers ?? new Headers(request.headers);
  for (const name of DROP_REQUEST_HEADERS) headers.delete(name);
  const hasBody = !["GET", "HEAD"].includes(request.method);
  const upstream = await fetch(upstreamUrl, {
    method: request.method,
    headers,
    body: hasBody ? (init.body !== undefined ? init.body : await request.arrayBuffer()) : undefined,
    redirect: "manual",
  });
  const response = new Response(upstream.body, upstream);
  // Keep framework slash redirects on this origin so cookies continue to be sent.
  const location = response.headers.get("location");
  if (location) {
    const redirectUrl = new URL(location, upstreamUrl);
    if (redirectUrl.origin === target.origin) {
      const path = base && redirectUrl.pathname.startsWith(`${base}/`) ? redirectUrl.pathname.slice(base.length) : redirectUrl.pathname;
      response.headers.set("location", clientUrl.origin + path + redirectUrl.search);
    }
  }
  return response;
}

/** prod: pass everything through, cookies included (they are scoped to this origin by the browser). */
function proxyProd(request: Request, target: URL): Promise<Response> {
  return forward(request, target);
}

async function proxyB2b(request: Request, target: URL, secure: boolean): Promise<Response> {
  const path = new URL(request.url).pathname;
  const headers = new Headers(request.headers);
  const access = readCookie(request, ACCESS_COOKIE);
  // Our token cookies stay on this side of the door.
  headers.delete("cookie");

  if (path === `${IDENTITY_PREFIX}login` && request.method === "POST") {
    const upstream = await forward(request, target, { headers });
    if (!upstream.ok) return upstream;
    const tokens = (await upstream.json()) as TokenBody;
    return json(200, { ok: true }, tokenCookies(tokens, secure).map((c) => ["Set-Cookie", c] as [string, string]));
  }

  if (path === `${IDENTITY_PREFIX}refresh` && request.method === "POST") {
    const refresh = readCookie(request, REFRESH_COOKIE);
    if (!refresh) return json(401, { detail: "Not signed in" }, clearCookies(secure).map((c) => ["Set-Cookie", c] as [string, string]));
    headers.set("Content-Type", "application/json");
    const upstream = await forward(request, target, { headers, body: JSON.stringify({ refresh_token: refresh }) });
    if (!upstream.ok) {
      return json(upstream.status, { detail: "Session expired" }, clearCookies(secure).map((c) => ["Set-Cookie", c] as [string, string]));
    }
    const tokens = (await upstream.json()) as TokenBody;
    return json(200, { ok: true }, tokenCookies(tokens, secure).map((c) => ["Set-Cookie", c] as [string, string]));
  }

  if (access && !headers.has("authorization")) headers.set("Authorization", `Bearer ${access}`);

  if (path === `${IDENTITY_PREFIX}logout` && request.method === "POST") {
    const upstream = await forward(request, target, { headers, body: null });
    const response = new Response(null, { status: upstream.ok || upstream.status === 401 ? 204 : upstream.status });
    for (const c of clearCookies(secure)) response.headers.append("Set-Cookie", c);
    return response;
  }

  const response = await forward(request, target, { headers });
  // Backends must never set cookies on the dashboard origin in b2b mode.
  response.headers.delete("set-cookie");
  return response;
}

export async function handleApi(request: Request, env: ProxyEnv): Promise<Response> {
  const url = new URL(request.url);
  const kind = backendKind(env);

  if (url.pathname === "/api/__dashboard") {
    return json(200, { backend: kind });
  }

  const target = targetOf(env);
  if (!target) return json(503, { detail: "BACKEND_TARGET is not configured" });

  // Same-origin only: the SPA is the only legitimate caller of this door.
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin && request.method !== "GET" && request.method !== "HEAD") {
    return json(403, { detail: "Cross-origin request refused" });
  }

  const secure = url.protocol === "https:";
  const response = kind === "b2b" ? await proxyB2b(request, target, secure) : await proxyProd(request, target);
  response.headers.set("Cache-Control", response.headers.get("Cache-Control") ?? "no-store");
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}
