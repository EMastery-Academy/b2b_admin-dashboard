import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Badge, Button, Card, Empty, ErrorAlert, Field, Loading } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { SearchBox } from "@/components/ui/paged-list";
import { toast } from "@/components/ui/toast";
import { crm, crmKeys, type PageCandidate, type PageKind } from "@/lib/api/crm";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { Seg } from "@/features/crm/ui";

type Kind = PageKind;

/**
 * Deals that can get a company page now, read live from the CRM: proposal stages for the offer
 * page, won for onboarding. One click creates the page (or refreshes it when one is live); a
 * deal id can still be typed for a deal outside those stages. A needs-analysis page can also be made
 * for a company with no deal yet; it opens in the page editor.
 */
export function DealPicker({ onCreated }: { onCreated: () => void }) {
  const t = useT();
  const client = useQueryClient();
  const [kind, setKind] = useState<Kind>("offer");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<PageCandidate | null>(null);
  const [manual, setManual] = useState(false);
  const [dealId, setDealId] = useState("");
  const [company, setCompany] = useState("");
  const [slug, setSlug] = useState("");
  const navigate = useNavigate();

  const list = useQuery({
    queryKey: crmKeys.pageCandidates(kind, q),
    queryFn: () => crm.pageCandidates(kind, q || undefined),
    staleTime: 15_000,
  });
  const create = useMutation({
    mutationFn: (id: number | null) => crm.createPage(id, kind, id ? {} : { company: company.trim(), slug: slug.trim() || undefined }),
    onSuccess: (out) => {
      toast.success(t("الصفحة جاهزة", "Page ready"), String(out.url ?? ""));
      setPicked(null);
      setDealId("");
      setCompany("");
      setSlug("");
      void client.invalidateQueries({ queryKey: ["crm", "page-candidates"] });
      onCreated();
      // A needs page is made to be tailored: brand, copy and form.
      if (kind === "needs" && typeof out.hash === "string") navigate(`/pages/${out.hash}`);
    },
  });

  const readOnly = list.data?.read_only === true;
  const kindLabel =
    kind === "offer" ? t("صفحة عرض السعر", "offer page") : kind === "needs" ? t("نموذج تحليل الاحتياج", "needs-analysis page") : t("صفحة التهيئة", "onboarding page");
  const items = list.data?.items ?? [];
  const name = (d: PageCandidate) => d.company || d.title || `#${d.bitrix_deal_id}`;

  return (
    <Card
      title={t("إنشاء صفحة من صفقة", "Create from a deal")}
      actions={
        <Seg
          value={kind}
          onChange={(v) => setKind(v as Kind)}
          label={t("نوع الصفحة", "Page kind")}
          options={[
            { value: "offer", label: t("عرض السعر", "Offer") },
            { value: "onboarding", label: t("التهيئة", "Onboarding") },
            { value: "needs", label: t("تحليل الاحتياج", "Needs analysis") },
          ]}
        />
      }
    >
      <div className="pg-pick">
        <p className="b2b-muted" style={{ margin: 0 }}>
          {kind === "offer"
            ? t("الصفقات الموجودة الآن في مراحل عرض السعر، من Bitrix مباشرة.", "Deals in the proposal stages right now, live from Bitrix.")
            : kind === "needs"
              ? t("نموذج تحليل احتياج بهوية الشركة لأي صفقة مفتوحة، أو لشركة بلا صفقة من الأسفل.", "A company-branded needs-analysis form for any open deal, or for a company without a deal below.")
              : t("الصفقات الرابحة من Bitrix مباشرة، لتجهيز صفحة التهيئة.", "Won deals, live from Bitrix, to prepare the onboarding page.")}
          {list.data?.stages.length ? ` ${t("المراحل:", "Stages:")} ${list.data.stages.map((s) => s.name).join("، ")}` : null}
        </p>

        {kind === "needs" && !readOnly ? (
          <form
            className="pg-pick__solo"
            onSubmit={(e) => {
              e.preventDefault();
              if (company.trim()) create.mutate(null);
            }}
          >
            <strong>{t("شركة بلا صفقة", "Company without a deal")}</strong>
            <Field id="needs-company" label={t("اسم الشركة", "Company name")} value={company} onChange={setCompany} required maxLength={200} placeholder="الشركة السعودية لخدمات السيارات والمعدات (ساسكو)" />
            <Field
              id="needs-slug"
              label={t("اسم الرابط (اختياري)", "Link name (optional)")}
              value={slug}
              onChange={(v) => setSlug(v.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
              maxLength={48}
              dir="ltr"
              placeholder="sasco"
              hint={t("بالإنجليزية، مثل sasco. فارغ = من اسم الشركة.", "Latin letters, e.g. sasco. Empty = from the company name.")}
            />
            <Button kind="primary" type="submit" icon="plus" label={t("إنشاء النموذج", "Create form")} disabled={create.isPending || !company.trim()} />
          </form>
        ) : null}

        {readOnly ? (
          <p className="pg-pick__note">
            {t(
              "حتى الانتقال إلى النظام الجديد، ينشئ النظام الحالي الصفحات تلقائيًا عند وصول الصفقة إلى المرحلة، وتظهر هنا خلال دقيقتين. الإنشاء اليدوي متوقف مؤقتًا.",
              "Until the cutover, the live system creates pages automatically when a deal reaches the stage; they show here within two minutes. Manual creation is paused.",
            )}
          </p>
        ) : null}

        <div className="pg-pick__bar">
          <SearchBox
            placeholder={t("شركة، اسم، بريد أو رقم الصفقة", "Company, name, email or deal id")}
            value={text}
            onChange={setText}
            onSubmit={setQ}
          />
          <Button kind="ghost" sm icon="refresh" label={t("تحديث القائمة", "Refresh list")} onClick={() => void list.refetch()} disabled={list.isFetching} />
        </div>

        {list.isLoading ? <Loading /> : <ErrorAlert error={list.error} />}
        {list.data && !items.length ? <Empty icon="inbox" text={t("لا توجد صفقات في هذه المراحل الآن.", "No deals in these stages right now.")} /> : null}

        {items.length ? (
          <div className="pg-pick__list">
            {items.map((d) => (
              <div key={d.bitrix_deal_id} className="pg-pick__item">
                <div>
                  <div className="pg-pick__title">
                    <span>{name(d)}</span>
                    <Badge
                      def={{
                        label: { ar: d.stage_name ?? d.stage_id ?? "", en: d.stage_name ?? d.stage_id ?? "" },
                        tone: kind === "onboarding" ? "success" : "info",
                      }}
                    />
                    {d.page ? <Badge def={{ label: { ar: "صفحة فعّالة", en: "Live page" }, tone: "success" }} /> : null}
                  </div>
                  <div className="pg-pick__meta">
                    <span className="b2b-mono">#{d.bitrix_deal_id}</span>
                    {d.title && d.company && d.title !== d.company ? <span>{d.title}</span> : null}
                    {d.contact_name ? <span>{d.contact_name}</span> : null}
                    {d.amount != null ? <span className="ma-num">{formatNumber(d.amount)} {d.currency ?? ""}</span> : null}
                    {d.assignee_name ? <span>{t("المسؤول:", "Rep:")} {d.assignee_name}</span> : null}
                    {d.modified_at ? <span>{t("آخر تعديل:", "Updated:")} {formatDateTime(d.modified_at)}</span> : null}
                    <span>
                      {d.page
                        ? `${formatNumber(d.page.views)} ${t("مشاهدة", "views")}`
                        : t("لا توجد صفحة بعد", "No page yet")}
                    </span>
                  </div>
                </div>
                <div className="pg-pick__actions">
                  {d.crm_url ? <Button kind="ghost" sm icon="link" label="Bitrix" href={d.crm_url} target="_blank" rel="noreferrer" /> : null}
                  {d.page ? <Button kind="ghost" sm icon="link" label={t("فتح الصفحة", "Open page")} href={d.page.url} target="_blank" rel="noreferrer" /> : null}
                  {readOnly ? null : (
                  <Button
                    kind={d.page ? "soft" : "primary"}
                    sm
                    icon={d.page ? "refresh" : "plus"}
                    label={d.page ? t("تحديث الصفحة", "Refresh page") : t("إنشاء الصفحة", "Create page")}
                    onClick={() => setPicked(d)}
                  />
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div hidden={readOnly}>
          <Button
            kind="ghost"
            sm
            icon={manual ? "up" : "down"}
            label={t("الصفقة غير موجودة؟ أدخل رقمها", "Deal not listed? Enter its id")}
            onClick={() => setManual((v) => !v)}
          />
          {manual ? (
            <form
              className="b2b-toolbar"
              style={{ alignItems: "end", marginBlockStart: "var(--space-2)" }}
              onSubmit={(e) => {
                e.preventDefault();
                if (Number(dealId) > 0) create.mutate(Number(dealId));
              }}
            >
              <Field id="deal-id" label={t("رقم الصفقة في Bitrix", "Bitrix deal id")} type="number" value={dealId} onChange={setDealId} required min={1} />
              <Button kind="primary" type="submit" icon="plus" label={`${t("إنشاء", "Create")} ${kindLabel}`} disabled={create.isPending || !(Number(dealId) > 0)} />
            </form>
          ) : null}
        </div>
        <ErrorAlert error={create.error} />
      </div>

      <ConfirmModal
        open={Boolean(picked)}
        onOpenChange={(open) => !open && setPicked(null)}
        title={picked?.page ? t("تحديث الصفحة؟", "Refresh this page?") : t("إنشاء الصفحة؟", "Create this page?")}
        message={
          picked
            ? t(
                `${kindLabel} لـ «${name(picked)}» (#${picked.bitrix_deal_id}). يُحفظ الرابط في الصفقة على Bitrix ويُضاف تعليق للمسؤول.`,
                `The ${kindLabel} for “${name(picked)}” (#${picked.bitrix_deal_id}). The link is saved on the Bitrix deal with a comment for the rep.`,
              )
            : ""
        }
        confirmLabel={picked?.page ? t("تحديث", "Refresh") : t("إنشاء", "Create")}
        loading={create.isPending}
        onConfirm={() => picked && create.mutate(picked.bitrix_deal_id)}
      />
    </Card>
  );
}
