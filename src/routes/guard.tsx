import { useEffect, type ReactNode } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "@/lib/auth/store";
import { firstAllowedHref, useVisibleNav } from "@/components/layout/shell";
import { Empty } from "@/components/ui/kit";
import { useT } from "@/lib/i18n";

/** Session gate: unauthenticated visitors go to /login and come back afterwards. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const status = useAuth((state) => state.status);
  const bootstrap = useAuth((state) => state.bootstrap);
  const navigate = useNavigate();

  useEffect(() => {
    const here = `${window.location.pathname}${window.location.search}`;
    const login = here === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`;
    bootstrap()
      .then((admin) => {
        if (!admin) navigate(login, { replace: true });
      })
      .catch(() => navigate(login, { replace: true }));
  }, [bootstrap, navigate]);

  if (status !== "authenticated") return <div className="ma-splash">…</div>;
  return <>{children}</>;
}

/** `/` → the first page the admin's scopes cover. */
export function LandingRedirect() {
  const t = useT();
  const href = firstAllowedHref(useVisibleNav());
  if (!href) return <Empty icon="shield" text={t("حسابك لا يملك صلاحيات على عمليات B2B.", "Your account has no B2B operations scopes.")} />;
  return <Navigate to={href} replace />;
}
