# Mastery B2B operations dashboard

One place for the Sales Academy team to run B2B sales ops: pipeline, stats, company pages, email studio,
automations, channels, integrations and settings. Vite + React 19 SPA on Cloudflare Pages
(`mastery-b2b-admin`). Plan: `~/.claude/plans/pasted-content-id-d7f3-b2b-mastery-b2b-logical-fog.md`.

## How it talks to the backend

The SPA only calls `/api/*` on its own origin. `functions/_lib/proxy.ts` forwards to `BACKEND_TARGET`
(the Vite dev server runs the same code):

| `BACKEND_KIND` | Backend | Session |
|---|---|---|
| `prod` (default) | newwebsitebackend | backend sets `b2c_admin_*` httpOnly cookies; scopes `admin:marketing:*` |
| `b2b` | b2b_backend | the proxy keeps bearer tokens in httpOnly cookies (`mb2b_at`, `mb2b_rt`) and adds `Authorization` |

`GET /api/__dashboard` tells the SPA which kind is live, so the cutover is a Pages variable change.
The UI checks capabilities (`src/lib/backend/capabilities.ts`), mapped to each backend's scopes.

## Develop

```bash
npm install
cp .env.example .env.local          # BACKEND_KIND + BACKEND_TARGET
npm run dev                         # http://localhost:5180
```

Production b2b_backend: `BACKEND_KIND=b2b BACKEND_TARGET=https://api.v3.emasteryacademy.com/_b2b` (a path prefix in the target is kept). Local b2b_backend: `BACKEND_KIND=b2b BACKEND_TARGET=http://localhost:8020 npm run dev`, admin accounts via
`docker exec -e ADMIN_PASSWORD=… b2b_backend python scripts/provision_admin.py --email … --scopes '*'`.

## API parity

Until the cutover every endpoint the dashboard uses must exist in both backends with the same path.
List new ones in `src/lib/api/endpoints.json`; `scripts/fetch-openapi.sh` refreshes `openapi/*.json`,
`npm run api:parity` checks them (CI runs it), `npm run api:types` generates TS types.

## Deploy

Push to `main` → GitHub Actions → `wrangler pages deploy`. Repo secrets `CLOUDFLARE_API_TOKEN`,
`CLOUDFLARE_ACCOUNT_ID`; Pages project variables `BACKEND_TARGET`, `BACKEND_KIND`.

UI kit (tokens, `components/ui`, `components/ai`, charts) is copied from mastery-admin-public; keep
changes compatible so pieces can move into a shared package later.
