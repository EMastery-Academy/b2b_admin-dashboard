import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { useAuth } from "@/lib/auth/store";
import { ApiError } from "@/lib/api/client";
import { useT } from "@/lib/i18n";
import { Alert, Button, Field } from "@/components/ui/kit";

/** Only same-app paths, never `//host` or absolute URLs. */
function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}

export default function LoginPage() {
  const login = useAuth((state) => state.login);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const t = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <main className="ma-login">
      <div className="ma-login__card">
        <header>
          <svg className="ma-logo" width="168" height="19" role="img" aria-label={t("ماستري أكاديمي", "Mastery Academy")}>
            <use href="#ma-logo" />
          </svg>
          <h1 className="ma-login__title">{t("لوحة عمليات المبيعات B2B", "B2B sales operations")}</h1>
          <p className="ma-login__lead">{t("لفرق المبيعات والتسويق والمحتوى.", "For the sales, marketing and content teams.")}</p>
        </header>
        <form
          className="ma-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await login(email, password);
              navigate(safeNext(params.get("next")), { replace: true });
            } catch (err) {
              setError(
                err instanceof ApiError && err.status === 401
                  ? t("البريد الإلكتروني أو كلمة المرور غير صحيحة.", "Wrong email or password.")
                  : err instanceof ApiError && err.status === 429
                    ? t("محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.", "Too many attempts. Wait a moment and try again.")
                    : err instanceof Error
                      ? err.message
                      : t("فشل تسجيل الدخول.", "Sign-in failed."),
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field id="email" type="email" label={t("البريد الإلكتروني", "Email")} autoComplete="email" dir="ltr" required value={email} onChange={setEmail} />
          <Field id="password" type="password" label={t("كلمة المرور", "Password")} autoComplete="current-password" dir="ltr" required value={password} onChange={setPassword} />
          {error ? <Alert kind="danger" title={t("تعذّر تسجيل الدخول", "Couldn't sign in")}>{error}</Alert> : null}
          <Button kind="primary" block type="submit" disabled={busy} aria-busy={busy || undefined} label={busy ? t("جارٍ الدخول…", "Signing in…") : t("دخول", "Sign in")} />
        </form>
      </div>
    </main>
  );
}
