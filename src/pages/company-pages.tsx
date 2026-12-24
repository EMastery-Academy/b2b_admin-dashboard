import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Badge, Button, Card, Empty, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { AppLink } from "@/components/ui/app-link";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { crm, crmKeys, type CompanyPage, type PageKind } from "@/lib/api/crm";
import { useCan } from "@/lib/auth/store";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { DealPicker } from "@/features/crm/deal-picker";
import { Seg } from "@/features/crm/ui";
import { NeedsExportButtons } from "@/features/needs/exports";

const KIND_LABEL: Record<PageKind, { ar: string; en: string }> = {
  offer: { ar: "عرض", en: "Offer" },
  onboarding: { ar: "انضمام", en: "Onboarding" },
  needs: { ar: "تحليل احتياج", en: "Needs analysis" },
};

function NeedsCell({ page }: { page: CompanyPage }) {
  const t = useT();
  const n = page.needs;
  if (page.kind !== "needs" || !n) return <span className="b2b-muted">—</span>;
  const several = (n.people ?? 0) > 1 || (n.versions ?? 0) > 1;
  const who = n.respondent_name || several ? (
    <span className="pg-needs__step b2b-muted">
      {n.respondent_name}
      {several ? ` · ${t(`أشخاص: ${n.people ?? 1}، نسخ: ${n.versions ?? 0}`, `people: ${n.people ?? 1}, versions: ${n.versions ?? 0}`)}` : null}
    </span>
  ) : null;
  if (n.status === "submitted")
    return (
      <span className="pg-needs">
        <Badge def={{ label: { ar: `أُرسل ${n.submitted_at ? formatDateTime(n.submitted_at) : ""}`, en: `Submitted ${n.submitted_at ? formatDateTime(n.submitted_at) : ""}` }, tone: "success" }} />
        {who}
      </span>
    );
  if (n.status === "draft")
    return (
      <span className="pg-needs">
        <span className="pg-progress" title={n.updated_at ? formatDateTime(n.updated_at) : undefined}>
          <span className="pg-progress__bar"><span style={{ width: `${n.progress_pct}%` }} /></span>
          <span className="ma-num">{formatNumber(n.progress_pct)}٪</span>
        </span>
        {n.step ? (
          <span className="pg-needs__step">
            {t("توقّف عند", "Stopped at")} <strong>{n.step.title}</strong>{" "}
            <span className="ma-num b2b-muted">({formatNumber(n.step.index)}/{formatNumber(n.step.total)})</span>
          </span>
        ) : null}
        {who}
      </span>
    );
  return <span className="b2b-muted">{t("لم يبدأ", "Not started")}</span>;
}

type Filter = "all" | "needs" | "submitted" | "draft";

function matches(p: CompanyPage, filter: Filter): boolean {
  if (filter === "all") return true;
  if (p.kind !== "needs") return false;
  return filter === "needs" || p.needs?.status === filter;
}

export default function CompanyPagesPage() {
  const t = useT();
  const canManage = useCan("pages.manage");
  const client = useQueryClient();
  const [revoking, setRevoking] = useState<CompanyPage | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const pages = useQuery({ queryKey: crmKeys.pages, queryFn: () => crm.pages() });
  const revoke = useMutation({
    mutationFn: (hash: string) => crm.revokePage(hash),
    onSuccess: () => {
      setRevoking(null);
      void client.invalidateQueries({ queryKey: crmKeys.pages });
    },
  });

  const all = Array.isArray(pages.data) ? pages.data : [];
  const rows = all.filter((p) => matches(p, filter));
  const count = (f: Filter) => formatNumber(all.filter((p) => matches(p, f)).length);
  return (
    <>
      <PageHead
        title={t("صفحات الشركات", "Company pages")}
        sub={t("صفحات العرض والانضمام ونماذج تحليل الاحتياج، بهوية كل شركة", "Offer, onboarding and needs-analysis pages, in each company's brand")}
        actions={<Button kind="ghost" sm icon="edit" label={t("قالب نموذج الاحتياج", "Needs form template")} href="/pages/template" />}
      />
      {canManage ? <DealPicker onCreated={() => void client.invalidateQueries({ queryKey: crmKeys.pages })} /> : null}

      <div className="pg-filter">
        <Seg
          label={t("تصفية الصفحات", "Filter pages")}
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `${t("الكل", "All")} · ${count("all")}` },
            { value: "needs", label: `${t("نماذج الاحتياج", "Needs forms")} · ${count("needs")}` },
            { value: "submitted", label: `${t("أُرسلت", "Submitted")} · ${count("submitted")}` },
            { value: "draft", label: `${t("لم تكتمل", "Not finished")} · ${count("draft")}` },
          ]}
        />
      </div>

      <Card flush className="b2b-section">
        {pages.isLoading ? <Loading /> : <ErrorAlert error={pages.error} />}
        {pages.data && !rows.length ? <Empty text={filter === "all" ? t("لا توجد صفحات.", "No pages yet.") : t("لا توجد صفحات بهذا التصنيف.", "No pages match this filter.")} /> : null}
        {rows.length ? (
          <table className="ma-table">
            <thead>
              <tr>
                <th>{t("الشركة", "Company")}</th><th>{t("النوع", "Kind")}</th><th>{t("الصفقة", "Deal")}</th><th>{t("المشاهدات", "Views")}</th>
                <th>{t("آخر مشاهدة", "Last viewed")}</th><th>{t("النموذج", "Form")}</th><th>{t("الحالة", "State")}</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.page_hash}>
                  {/* The name opens the page here in the dashboard: opening the public link would count as a customer view. */}
                  <td><AppLink to={`/pages/${p.page_hash}`}>{p.company ?? p.slug ?? p.page_hash}</AppLink></td>
                  <td>{t(KIND_LABEL[p.kind]?.ar ?? p.kind, KIND_LABEL[p.kind]?.en ?? p.kind)}</td>
                  <td className="b2b-mono">{p.bitrix_deal_id ?? "—"}</td>
                  <td className="ma-num">{formatNumber(p.views ?? 0)}</td>
                  <td>{p.last_viewed_at ? formatDateTime(p.last_viewed_at) : "—"}</td>
                  <td><NeedsCell page={p} /></td>
                  <td>{p.revoked_at ? <Badge def={{ label: { ar: "ملغاة", en: "Revoked" }, tone: "neutral" }} /> : <Badge def={{ label: { ar: "فعّالة", en: "Live" }, tone: "success" }} />}</td>
                  <td>
                    <span className="pg-row-actions">
                      <Button kind="soft" sm icon={p.kind === "needs" ? "edit" : "eye"} label={p.kind === "needs" ? t("تحرير", "Edit") : t("الهوية", "Brand")} href={`/pages/${p.page_hash}${p.kind === "needs" ? "?tab=form" : ""}`} />
                      {p.kind === "needs" && p.needs && p.needs.status !== "new" ? <NeedsExportButtons hash={p.page_hash} compact /> : null}
                      {canManage && !p.revoked_at ? <Button kind="ghost" sm icon="x" label={t("إلغاء الرابط", "Revoke")} onClick={() => setRevoking(p)} /> : null}
                    </span>
                  </td>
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
