import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter } from "react-router-dom";

import { Shell } from "@/components/layout/shell";
import { LandingRedirect, RequireAdmin } from "@/routes/guard";
import LoginPage from "@/pages/login";
import { Loading } from "@/components/ui/kit";

const Placeholder = lazy(() => import("@/pages/placeholder"));

const PAGES: Record<string, ReturnType<typeof lazy>> = {
  overview: lazy(() => import("@/pages/overview")),
  pipeline: lazy(() => import("@/pages/pipeline")),
  "pipeline/:leadId": lazy(() => import("@/pages/lead-detail")),
  deals: lazy(() => import("@/pages/deals")),
  meetings: lazy(() => import("@/pages/meetings")),
  pages: lazy(() => import("@/pages/company-pages")),
  "pages/template": lazy(() => import("@/pages/needs-template")),
  "pages/:hash": lazy(() => import("@/pages/company-page-editor")),
  assessments: lazy(() => import("@/pages/assessments")),
  "assessments/:assessmentId": lazy(() => import("@/pages/assessment-detail")),
  contacts: lazy(() => import("@/pages/contacts")),
  forms: lazy(() => import("@/pages/forms")),
  flows: lazy(() => import("@/pages/flows")),
  "flows/builtin/:key": lazy(() => import("@/pages/flow-editor")),
  "flows/journey/:key": lazy(() => import("@/pages/journey-editor")),
  "flows/:flowId": lazy(() => import("@/pages/flow-editor")),
  runs: lazy(() => import("@/pages/runs")),
  campaigns: lazy(() => import("@/pages/campaigns")),
  whatsapp: lazy(() => import("@/pages/whatsapp")),
  "email-senders": lazy(() => import("@/pages/email-senders")),
  integrations: lazy(() => import("@/pages/integrations")),
  stages: lazy(() => import("@/pages/stages")),
  emails: lazy(() => import("@/pages/emails")),
  "emails/:key": lazy(() => import("@/pages/email-editor")),
  settings: lazy(() => import("@/pages/settings")),
  site: lazy(() => import("@/pages/site")),
  team: lazy(() => import("@/pages/team")),
  ai: lazy(() => import("@/pages/ai-access")),
  webhooks: lazy(() => import("@/pages/webhooks")),
};

const OAuthConsent = lazy(() => import("@/pages/oauth-consent"));

function page(element: ReactNode) {
  return <Suspense fallback={<Loading />}>{element}</Suspense>;
}

/** Pages still waiting for their backend. */
const PLACEHOLDERS: string[] = [];

export const ROUTER = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    // AI apps' OAuth consent (claude.ai, ChatGPT…): signed in, outside the shell.
    path: "/oauth/consent",
    element: (
      <RequireAdmin>
        {page(<OAuthConsent />)}
      </RequireAdmin>
    ),
  },
  {
    path: "/",
    element: (
      <RequireAdmin>
        <Shell />
      </RequireAdmin>
    ),
    children: [
      { index: true, element: <LandingRedirect /> },
      ...Object.entries(PAGES).map(([path, Page]) => ({ path, element: page(<Page />) })),
      ...PLACEHOLDERS.map((path) => ({ path, element: page(<Placeholder />) })),
    ],
  },
]);
