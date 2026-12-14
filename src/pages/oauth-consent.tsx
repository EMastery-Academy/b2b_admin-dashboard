import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";

import { Alert, Badge, Button, ErrorAlert, Loading } from "@/components/ui/kit";
import { ApiError } from "@/lib/api/client";
import { ai, aiKeys } from "@/lib/api/ai";
import { useAuth } from "@/lib/auth/store";
import { useT } from "@/lib/i18n";
import { CapabilityChecks, ScopeChecks } from "@/pages/ai-access";

/**
 * OAuth consent for AI apps (claude.ai, ChatGPT, Claude Desktop, VS Code…) connecting to `/mcp`.
 * The API's /authorize parks the request and sends the browser here with `?request=<id>`; approving
 * returns the app's redirect URL with a one-time code.
 */
export default function OAuthConsentPage() {
  const t = useT();
  const [params] = useSearchParams();
  const requestId = params.get("request") ?? "";
  const email = useAuth((s) => s.admin?.email);
  const request = useQuery({ queryKey: aiKeys.request(requestId), queryFn: () => ai.request(requestId), enabled: Boolean(requestId), retry: false });
  // null = not touched yet: what the app asked for, or the read scopes.
  const [picked, setScopes] = useState<string[] | null>(null);
  const [caps, setCaps] = useState<string[]>([]);
  const [full, setFull] = useState(false);
  const [never, setNever] = useState(false);

  const asked = request.data?.requested_scopes ?? [];
  const scopes = picked ?? (asked.length ? asked : (request.data?.offered_scopes ?? []).filter((s) => s.endsWith(":read")));

  const go = (url: string) => window.location.assign(url);
  const approve = useMutation({
    mutationFn: () => ai.approve(requestId, { scopes: full ? [] : scopes, capabilities: full ? [] : caps, groups: [], full_access: full, never_expires: never }),
    onSuccess: (out) => go(out.redirect_to),
  });
  const deny = useMutation({ mutationFn: () => ai.deny(requestId), onSuccess: (out) => go(out.redirect_to) });

  const forbidden = request.error instanceof ApiError && request.error.status === 403;
  const view = request.data;
  return (
    <main className="ma-login">
      <div className="ma-login__card ai-consent">
        <header>
          <svg className="ma-logo" width="168" height="19" role="img" aria-label={t("ماستري أكاديمي", "Mastery Academy")}>
            <use href="#ma-logo" />
          </svg>
        </header>
        {!requestId ? <Alert kind="danger" title={t("رابط الموافقة ناقص.", "This consent link is incomplete.")} /> : null}
        {request.isLoading ? <Loading /> : null}
        {forbidden ? (
          <Alert kind="danger" title={t("حسابك لا يملك صلاحية ربط تطبيقات الذكاء الاصطناعي (ai:use).", "Your account cannot connect AI apps (ai:use).")} />
        ) : request.error ? (
          <ErrorAlert error={request.error} />
        ) : null}
        {view ? (
          <>
            <h1 className="ma-login__title">{t(`ربط «${view.client_name}» بـ${view.resource_name}`, `Connect “${view.client_name}” to ${view.resource_name}`)}</h1>
            <p className="ma-login__lead">
              {t(
                `سيعمل «${view.client_name}» باسمك (${email ?? ""}) ضمن ما تختاره هنا وصلاحياتك الحالية فقط.`,
                `“${view.client_name}” will act as you (${email ?? ""}), within what you pick here and your current permissions only.`,
              )}
            </p>
            <div className="ai-consent__chips">
              <Badge def={{ label: view.verified ? { ar: "منصة معروفة", en: "Known platform" } : { ar: "تطبيق على هذا الجهاز", en: "App on this device" }, tone: view.verified ? "success" : "info" }} />
              {view.already_connected ? <Badge def={{ label: { ar: "مرتبط سابقًا، ستتحدث الصلاحيات", en: "Already connected; access will be updated" }, tone: "neutral" }} /> : null}
            </div>
            <p className="ai-sub">
              {t("بعد الموافقة ستعود إلى ", "After approving you go back to ")}
              <strong dir="ltr">{view.redirect_host}</strong>
              {t(". تأكد أنه التطبيق الذي بدأت منه الربط.", ". Make sure it is the app you started from.")}
            </p>

            {view.can_full_access ? (
              <label className="tm-check ai-full">
                <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
                <span>
                  <strong>{t("وصول كامل", "Full access")}</strong>
                  <small>{t("كل صلاحياتك الحالية وكل القدرات. يبقى الإرسال والنشر بخطوتي تجربة ثم تأكيد.", "All your current permissions and every capability. Sends and publishing still take a dry run, then a confirmation.")}</small>
                </span>
              </label>
            ) : null}
            {view.can_never_expire ? (
              <label className="tm-check ai-full">
                <input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} />
                <span>
                  <strong>{t("بلا تاريخ انتهاء", "No end date")}</strong>
                  <small>{t("يبقى الاتصال حتى تفصله من «وصول الذكاء الاصطناعي». بدونه يُطلب الربط من جديد بعد 30 يومًا من عدم الاستخدام.", "Stays connected until you disconnect it in AI access. Without it, the app asks again after 30 idle days.")}</small>
                </span>
              </label>
            ) : null}

            {full ? (
              <Alert kind="warning" title={t("سيستطيع التطبيق فعل كل ما تستطيعه أنت. وافق فقط على تطبيق تثق به.", "The app can do everything you can. Only approve an app you trust.")} />
            ) : (
              <>
                <h4 className="tm-h">{t("ما يمكنه فعله", "What it can do")}</h4>
                <ScopeChecks offered={view.offered_scopes} value={scopes} onChange={setScopes} />
                {view.offered_capabilities.length ? (
                  <>
                    <h4 className="tm-h">{t("قدرات إضافية", "Extra capabilities")}</h4>
                    <CapabilityChecks offered={view.offered_capabilities} value={caps} onChange={setCaps} />
                  </>
                ) : null}
              </>
            )}

            <ErrorAlert error={approve.error ?? deny.error} />
            <div className="ai-consent__actions">
              <Button kind="ghost" label={t("رفض", "Deny")} disabled={deny.isPending || approve.isPending} onClick={() => deny.mutate()} />
              <Button
                kind="primary"
                label={t("السماح والربط", "Allow and connect")}
                disabled={approve.isPending || deny.isPending || (!full && !scopes.length)}
                aria-busy={approve.isPending || undefined}
                onClick={() => approve.mutate()}
              />
            </div>
            <a className="ai-sub" href="/ai">{t("إدارة التطبيقات المرتبطة", "Manage connected apps")}</a>
          </>
        ) : null}
      </div>
    </main>
  );
}
