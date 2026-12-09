import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, Empty, ErrorAlert, Field, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { toast } from "@/components/ui/toast";
import { crm, crmKeys, type CompanyPage } from "@/lib/api/crm";
import { useAuth, useCan } from "@/lib/auth/store";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";

export default function CompanyPagesPage() {
  const t = useT();
  const kind = useAuth((s) => s.kind);
  const canManage = useCan("pages.manage");
  const client = useQueryClient();
  const [dealId, setDealId] = useState("");
  const [pageKind, setPageKind] = useState<"offer" | "onboarding">("offer");
  const [revoking, setRevoking] = useState<CompanyPage | null>(null);

  const pages = useQuery({ queryKey: crmKeys.pages, queryFn: () => crm.pages(), enabled: kind === "prod" });
  const create = useMutation({
    mutationFn: () => crm.createPage(Number(dealId), pageKind),
    onSuccess: (out) => {
      toast.success(t("تم إنشاء الصفحة", "Page ready"), String(out.url ?? ""));
      setDealId("");
      void client.invalidateQueries({ queryKey: crmKeys.pages });
    },
  });
  const revoke = useMutation({
    mutationFn: (hash: string) => crm.revokePage(hash),
    onSuccess: () => {
      setRevoking(null);
      void client.invalidateQueries({ queryKey: crmKeys.pages });
    },
  });

  if (kind === "b2b")
    return (
      <>
        <PageHead title={t("صفحات الشركات", "Company pages")} />
        <Alert kind="info" title={t("غير متاحة بعد في الخادم الجديد", "Not on the new backend yet")}>
          {t("صفحات العروض والانضمام تُنقل إلى b2b_backend قبل التحويل.", "Offer and onboarding pages move to b2b_backend before cutover.")}
        </Alert>
      </>
    );

  const rows = Array.isArray(pages.data) ? pages.data : [];
  return (
    <>
      <PageHead title={t("صفحات الشركات", "Company pages")} sub={t("صفحات العرض والانضمام لكل صفقة", "Offer and onboarding pages per deal")} />
      {canManage ? (
        <Card title={t("إنشاء صفحة من صفقة", "Create from a deal")}>
          <form
            className="b2b-toolbar"
            style={{ alignItems: "end" }}
            onSubmit={(e) => {
              e.preventDefault();
              if (Number(dealId) > 0) create.mutate();
            }}
          >
            <Field id="deal-id" label={t("رقم الصفقة في Bitrix", "Bitrix deal id")} type="number" value={dealId} onChange={setDealId} required min={1} />
            <Field id="page-kind" label={t("النوع", "Kind")} value={pageKind} onChange={(v) => setPageKind(v as "offer" | "onboarding")}
              options={[["offer", t("عرض", "Offer")], ["onboarding", t("انضمام", "Onboarding")]]} />
            <Button kind="primary" type="submit" icon="plus" label={t("إنشاء", "Create")} disabled={create.isPending || !(Number(dealId) > 0)} />
          </form>
          <ErrorAlert error={create.error} />
        </Card>
      ) : null}

      <Card flush className="b2b-section">
        {pages.isLoading ? <Loading /> : <ErrorAlert error={pages.error} />}
        {pages.data && !rows.length ? <Empty text={t("لا توجد صفحات.", "No pages yet.")} /> : null}
        {rows.length ? (
          <table className="ma-table">
            <thead>
              <tr>
                <th>{t("الشركة", "Company")}</th><th>{t("النوع", "Kind")}</th><th>{t("الصفقة", "Deal")}</th><th>{t("المشاهدات", "Views")}</th>
                <th>{t("آخر مشاهدة", "Last viewed")}</th><th>{t("الحالة", "State")}</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.page_hash}>
                  <td>{p.url && !p.revoked_at ? <a href={p.url} target="_blank" rel="noreferrer">{p.company ?? p.slug ?? p.page_hash}</a> : (p.company ?? p.slug)}</td>
                  <td>{p.kind === "offer" ? t("عرض", "Offer") : t("انضمام", "Onboarding")}</td>
                  <td className="b2b-mono">{p.bitrix_deal_id ?? "—"}</td>
                  <td className="ma-num">{formatNumber(p.views ?? 0)}</td>
                  <td>{p.last_viewed_at ? formatDateTime(p.last_viewed_at) : "—"}</td>
                  <td>{p.revoked_at ? <Badge def={{ label: { ar: "ملغاة", en: "Revoked" }, tone: "neutral" }} /> : <Badge def={{ label: { ar: "فعّالة", en: "Live" }, tone: "success" }} />}</td>
                  <td>{canManage && !p.revoked_at ? <Button kind="ghost" sm icon="x" label={t("إلغاء الرابط", "Revoke")} onClick={() => setRevoking(p)} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>

      <ConfirmModal
        open={Boolean(revoking)}
        onOpenChange={(open) => !open && setRevoking(null)}
        tone="danger"
        title={t("إلغاء رابط الصفحة؟", "Revoke this page?")}
        message={t("سيتوقف الرابط عن العمل. المرحلة التالية للصفقة تنشئ رابطًا جديدًا.", "The link stops working. The deal's next proposal or won stage makes a new one.")}
        confirmLabel={t("إلغاء الرابط", "Revoke")}
        loading={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.page_hash)}
      />
    </>
  );
}
