import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";

import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Alert, Badge, Button, Card, ErrorAlert, Loading } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { meetingKeys, meetings, type MeetingHost } from "@/lib/api/meetings";
import { useT } from "@/lib/i18n";
import { HOST_STATUS, hostName, meetingErrorText } from "@/features/meetings/labels";

/** Who can host Google Meet meetings. Each host signs in to Google once, on any device. */
export function GoogleHostsCard({ canManage }: { canManage: boolean }) {
  const t = useT();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [result] = useState(() => (params.get("google") ? { ok: params.get("google") === "connected", reason: params.get("reason") } : null));
  const [removing, setRemoving] = useState<MeetingHost | null>(null);
  const hosts = useQuery({ queryKey: meetingKeys.hosts, queryFn: meetings.hosts });

  // Google sends the host back here with ?google=connected|error; it is read once above, then dropped.
  useEffect(() => {
    if (!params.has("google")) return;
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const key of ["google", "host", "reason"]) next.delete(key);
      return next;
    }, { replace: true });
  }, [params, setParams]);

  const connect = useMutation({
    mutationFn: async ({ host, copy }: { host: MeetingHost; copy: boolean }) => ({ url: (await meetings.connect(host.crm_user_id)).url, copy }),
    onSuccess: async ({ url, copy }) => {
      if (!copy) return window.location.assign(url);
      await navigator.clipboard.writeText(url);
      toast.success(t("نُسخ رابط الربط. صالح 10 دقائق ولمرة واحدة.", "Sign-in link copied. It works once, for 10 minutes."));
    },
  });
  const disconnect = useMutation({
    mutationFn: (host: MeetingHost) => meetings.disconnect(host.crm_user_id),
    onSuccess: () => {
      setRemoving(null);
      toast.success(t("أُلغي ربط الحساب", "Account disconnected"));
      void client.invalidateQueries({ queryKey: meetingKeys.hosts });
    },
  });

  return (
    <Card title={t("مضيفو Google Meet", "Google Meet hosts")} className="b2b-section" id="google">
      <p className="b2b-muted">
        {t(
          "يسجل كل مضيف الدخول إلى Google مرة واحدة بحسابه. بعدها تُنشأ اجتماعاته في تقويمه تلقائيًا. عميل بلا مندوب مربوط يأخذ المضيف الاحتياطي.",
          "Each host signs in to Google once with their own account. Their meetings then go into their calendar automatically. A customer whose rep is not connected gets the fallback host.",
        )}
      </p>
      {result ? (
        <Alert kind={result.ok ? "success" : "danger"} title={result.ok ? t("رُبط حساب Google", "Google account connected") : t("لم يكتمل ربط Google", "Google was not connected")}>
          {result.ok ? null : result.reason === "denied" ? t("رُفض الإذن في صفحة Google. أعد المحاولة ووافق على الوصول للتقويم.", "Access was refused on Google's page. Try again and allow calendar access.") : result.reason}
        </Alert>
      ) : null}
      {hosts.data && !hosts.data.ready ? <Alert kind="warning" title={t("Google Meet غير مهيأ على الخادم", "Google Meet is not configured on the server")}>{hosts.data.problem}</Alert> : null}
      <ErrorAlert error={meetingErrorText(hosts.error ?? connect.error ?? disconnect.error, t)} />
      {hosts.isLoading ? <Loading /> : null}
      <ul className="mt-hosts">
        {(hosts.data?.hosts ?? []).map((host) => (
          <li key={host.crm_user_id}>
            <div>
              <strong>{hostName(host)}</strong> {host.fallback ? <span className="ma-tag ma-tag--soft">{t("احتياطي", "Fallback")}</span> : null}
              <span className="b2b-mono mt-hosts__mail">{host.google_email ?? host.email ?? ""}</span>
            </div>
            <Badge def={HOST_STATUS[host.status]} />
            {canManage && hosts.data?.ready ? (
              <div className="mt-hosts__actions">
                {host.status === "connected" ? (
                  <Button kind="ghost" sm icon="x" label={t("إلغاء الربط", "Disconnect")} onClick={() => setRemoving(host)} />
                ) : (
                  <>
                    <Button kind="primary" sm icon="link" label={t("ربط على هذا الجهاز", "Connect on this device")} disabled={connect.isPending} onClick={() => connect.mutate({ host, copy: false })} />
                    <Button kind="soft" sm icon="copy" label={t("نسخ رابط للمضيف", "Copy link for the host")} disabled={connect.isPending} onClick={() => connect.mutate({ host, copy: true })} />
                  </>
                )}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <ConfirmModal
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        tone="danger"
        title={t(`إلغاء ربط ${hostName(removing ?? undefined)}؟`, `Disconnect ${hostName(removing ?? undefined)}?`)}
        message={t("تبقى اجتماعاته القادمة في Google، لكن لا يمكن تعديلها أو إلغاؤها من اللوحة حتى يُربط من جديد.", "Their upcoming meetings stay in Google, but cannot be changed or cancelled here until they connect again.")}
        confirmLabel={t("إلغاء الربط", "Disconnect")}
        loading={disconnect.isPending}
        onConfirm={() => removing && disconnect.mutate(removing)}
      />
    </Card>
  );
}
