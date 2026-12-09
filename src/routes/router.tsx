import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter } from "react-router-dom";

import { Shell } from "@/components/layout/shell";
import { LandingRedirect, RequireAdmin } from "@/routes/guard";
import LoginPage from "@/pages/login";
import { Loading } from "@/components/ui/kit";

const Placeholder = lazy(() => import("@/pages/placeholder"));

function page(element: ReactNode) {
  return <Suspense fallback={<Loading />}>{element}</Suspense>;
}

const PLACEHOLDERS = [
  "overview", "pipeline", "pipeline/:leadId", "deals", "pages", "contacts", "forms", "emails", "flows", "runs", "campaigns",
  "whatsapp", "email-senders", "integrations", "stages", "settings", "site", "team",
];

export const ROUTER = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    path: "/",
    element: (
      <RequireAdmin>
        <Shell />
      </RequireAdmin>
    ),
    children: [
      { index: true, element: <LandingRedirect /> },
      ...PLACEHOLDERS.map((path) => ({ path, element: page(<Placeholder />) })),
    ],
  },
]);
