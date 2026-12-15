import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, Empty, ErrorAlert, IconButton, Loading, PageHead } from "@/components/ui/kit";
import { ColorField, HEX_RE } from "@/components/ui/color-field";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { UploadZone, type UploadItem } from "@/components/ai/upload-zone";
import { toast } from "@/components/ui/toast";
import {
  crm,
  crmKeys,
  type CompanyBrand,
  type NeedsAnswers,
  type NeedsCopy,
  type NeedsDoc,
  type PageConfig,
  type PageRep,
} from "@/lib/api/crm";
import { useCan } from "@/lib/auth/store";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { Seg } from "@/features/crm/ui";
import { needsProblem, useAutosave, type SaveState } from "@/features/needs/autosave";
import { FormEditor } from "@/features/needs/form-editor";

type Tab = "brand" | "content" | "form" | "answers";

const FONT_LABEL: Record<string, string> = {
  mastery: "خط ماستري (الافتراضي)",
  "ibm-plex-arabic": "IBM Plex Sans Arabic",
  tajawal: "Tajawal",
  cairo: "Cairo",
  almarai: "Almarai",
  "noto-kufi": "Noto Kufi Arabic",
};

export default function CompanyPageEditorPage() {
  const { hash = "" } = useParams();
  const t = useT();
  const config = useQuery({ queryKey: crmKeys.pageConfig(hash), queryFn: () => crm.pageConfig(hash), staleTime: Infinity, refetchOnWindowFocus: false });
  if (config.isLoading) return <Loading />;
  if (!config.data)
    return (
      <>
        <PageHead title={hash} back={{ href: "/pages", label: t("صفحات الشركات", "Company pages") }} />
        <ErrorAlert error={config.error} />
      </>
    );
  return <Editor key={`${hash}:${config.dataUpdatedAt}`} config={config.data} />;
}

// ---------------------------------------------------------------- page

type PageDraft = { company: string; slug: string; copy: NeedsCopy | null; rep: PageRep; form: NeedsDoc | null };
type BrandDraft = { company: string; website: string; primary: string; accent: string; ink: string; font: string };

const brandDraft = (b: CompanyBrand): BrandDraft => ({
  company: b.company ?? "",
  website: b.website ?? "",
  primary: b.primary ?? "",
  accent: b.accent ?? "",
  ink: b.ink ?? "",
  font: b.font || "mastery",
});

function Editor({ config }: { config: PageConfig }) {
  const t = useT();
  const client = useQueryClient();
  const canEdit = useCan("pages.manage");
  const isNeeds = config.kind === "needs";
  const [tab, setTab] = useState<Tab>(isNeeds ? "form" : "brand");
  const [focusStep, setFocusStep] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const page = useAutosave<PageDraft>({
    initial: {
      company: config.company ?? "",
      slug: config.slug ?? "",
      copy: config.needs?.copy ?? null,
      rep: config.rep ?? {},
      form: config.needs?.form ?? null,
    },
    revision: config.revision,
    canEdit,
    save: async (d, base) => {
      const out = await crm.savePageConfig(config.hash, {
        base_revision: base,
        company: d.company.trim() || undefined,
        slug: isNeeds && d.slug.trim() ? d.slug.trim() : undefined,
        rep: d.rep,
        ...(isNeeds && d.copy ? { copy: d.copy } : {}),
        ...(isNeeds && d.form ? { form: d.form } : {}),
      });
      return out.revision;
    },
    onSaved: () => void client.invalidateQueries({ queryKey: crmKeys.pages }),
  });
  const draft = page.value;
  const patch = (p: Partial<PageDraft>) => page.setValue({ ...draft, ...p });

  const reset = useMutation({
    mutationFn: () => crm.resetPageForm(config.hash, page.revision()),
    onSuccess: (out) => {
      page.adopt({ ...draft, form: out.needs?.form ?? draft.form }, out.revision);
      setResetting(false);
      toast.info(t("استُعيد النموذج من القالب", "Form restored from the template"));
    },
  });

  const [logoUrl, setLogoUrl] = useState<string | null>(config.brand?.logo_url ?? null);
  const [brandState, setBrandState] = useState<{ state: SaveState; draft: BrandDraft | null }>({ state: "saved", draft: config.brand ? brandDraft(config.brand) : null });
  const onBrandDraft = useCallback((d: BrandDraft, state: SaveState) => setBrandState({ draft: d, state }), []);

  // Brand + rep + copy + form, as the page will show them: sent to the preview frame.
  const previewDraft = useMemo(
    () => ({
      company: draft.company || undefined,
      brand: brandState.draft
        ? {
            company: brandState.draft.company,
            primary: HEX_RE.test(brandState.draft.primary) ? brandState.draft.primary : null,
            accent: HEX_RE.test(brandState.draft.accent) ? brandState.draft.accent : null,
            ink: HEX_RE.test(brandState.draft.ink) ? brandState.draft.ink : null,
            font: brandState.draft.font,
            logo_url: logoUrl,
            website: brandState.draft.website || null,
          }
        : undefined,
      rep: draft.rep,
      copy: draft.copy ?? undefined,
      form: draft.form ?? undefined,
      step: tab === "form" && focusStep ? focusStep : isNeeds ? "intro" : undefined,
    }),
    [draft, brandState.draft, logoUrl, tab, focusStep, isNeeds],
  );

  const kindTitle = isNeeds ? t("نموذج تحليل الاحتياج", "Needs analysis") : config.kind === "offer" ? t("صفحة العرض", "Offer page") : t("صفحة التهيئة", "Onboarding page");
  const tabs: { value: Tab; label: string }[] = [
    { value: "brand", label: t("الهوية", "Brand") },
    { value: "content", label: t("المحتوى", "Content") },
    ...(isNeeds
      ? ([
          { value: "form", label: t("النموذج", "Form") },
          { value: "answers", label: t("الإجابات", "Answers") },
        ] as { value: Tab; label: string }[])
      : []),
  ];

  return (
    <>
      <PageHead
        title={`${kindTitle} · ${draft.company || config.company || config.hash}`}
        back={{ href: "/pages", label: t("صفحات الشركات", "Company pages") }}
        status={<SaveBadge state={page.state === "saved" ? brandState.state : page.state} />}
        actions={
          <>
            {config.url ? <Button kind="ghost" sm icon="link" label={t("فتح الصفحة", "Open page")} href={config.url} target="_blank" rel="noreferrer" /> : null}
            {config.url ? (
              <Button
                kind="ghost"
                sm
                icon="copy"
                label={t("نسخ الرابط", "Copy link")}
                onClick={() => void navigator.clipboard.writeText(config.url ?? "").then(() => toast.success(t("نُسخ الرابط", "Link copied")))}
              />
            ) : null}
          </>
        }
      />
      {config.revoked_at ? <Alert kind="warning" title={t("الرابط ملغى", "This link is revoked")}>{t("لا يفتح العميل الصفحة. التعديلات تُحفظ فقط.", "The company can't open it. Edits still save.")}</Alert> : null}
      {page.conflict ? (
        <Alert kind="warning" title={t("عدّل شخص آخر هذه الصفحة", "Someone else changed this page")}>
          <span className="ne-actions">
            <Button kind="soft" sm icon="refresh" label={t("تحميل الأحدث", "Load theirs")} onClick={() => void client.invalidateQueries({ queryKey: crmKeys.pageConfig(config.hash) })} />
            <Button kind="ghost" sm label={t("احتفظ بتعديلاتي", "Keep mine")} onClick={page.keepMine} />
          </span>
        </Alert>
      ) : null}
      {page.state === "error" ? <Alert kind="danger" title={t("تعذّر الحفظ", "Couldn't save")}>{page.failure}</Alert> : null}

      <div className="es-layout">
        <fieldset className="es-fieldset" disabled={!canEdit && tab !== "answers"}>
          <Seg value={tab} onChange={setTab} label={t("الأقسام", "Sections")} options={tabs} />

          {/* Stays mounted on other tabs so a pending brand save isn't dropped. */}
          <div hidden={tab !== "brand"}>
            {config.brand ? (
              <BrandPanel brand={config.brand} canEdit={canEdit} onDraft={onBrandDraft} onLogo={setLogoUrl} />
            ) : (
              <LinkBrand
                onLink={(id) =>
                  crm
                    .savePageConfig(config.hash, { base_revision: page.revision(), brand_id: id })
                    .then(() => client.invalidateQueries({ queryKey: crmKeys.pageConfig(config.hash) }))
                }
              />
            )}
          </div>

          {tab === "content" ? (
            <Card title={t("المحتوى", "Content")}>
              <div className="ne-grid">
                <TextField id="pc-company" label={t("اسم الشركة على الصفحة", "Company name on the page")} value={draft.company} onChange={(v) => patch({ company: v })} />
                {isNeeds ? (
                  <TextField
                    id="pc-slug"
                    label={t("اسم الرابط", "Link name")}
                    value={draft.slug}
                    dir="ltr"
                    onChange={(v) => patch({ slug: v.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
                    help={t("يغيّر الجزء الأول من الرابط فقط؛ الروابط القديمة تبقى تعمل.", "Changes only the first part of the link; old links keep working.")}
                  />
                ) : null}
              </div>
              {draft.copy ? <CopyFields copy={draft.copy} onChange={(copy) => patch({ copy })} /> : null}
              <h3 className="ne-h">{t("بطاقة المسؤول", "Rep card")}</h3>
              <div className="ne-grid">
                <TextField id="rep-name" label={t("الاسم", "Name")} value={draft.rep.name ?? ""} onChange={(v) => patch({ rep: { ...draft.rep, name: v } })} />
                <TextField id="rep-title" label={t("المسمى", "Title")} value={draft.rep.title ?? ""} onChange={(v) => patch({ rep: { ...draft.rep, title: v } })} />
                <TextField id="rep-phone" label={t("الجوال", "Phone")} dir="ltr" value={draft.rep.phone ?? ""} onChange={(v) => patch({ rep: { ...draft.rep, phone: v } })} />
                <TextField id="rep-wa" label={t("واتساب", "WhatsApp")} dir="ltr" value={draft.rep.whatsapp ?? ""} onChange={(v) => patch({ rep: { ...draft.rep, whatsapp: v } })} />
                <TextField id="rep-email" label={t("البريد", "Email")} dir="ltr" value={draft.rep.email ?? ""} onChange={(v) => patch({ rep: { ...draft.rep, email: v } })} />
              </div>
              <Issues issues={page.issues.filter((i) => !i.path.startsWith("/form") && !i.path.startsWith("/steps"))} />
            </Card>
          ) : null}

          {tab === "form" && draft.form ? (
            <Card
              title={t("أسئلة النموذج", "Form questions")}
              actions={canEdit ? <Button kind="ghost" sm icon="refresh" label={t("استعادة من القالب", "Restore from template")} onClick={() => setResetting(true)} /> : null}
            >
              <p className="b2b-muted ne-note">
                {t(
                  "هذه نسخة هذه الشركة من القالب: أخفوا ما لا يلزم، غيّروا النصوص والخيارات، أو أضيفوا أسئلة. لا يتأثر القالب ولا صفحات الشركات الأخرى.",
                  "This company's own copy of the template: hide what doesn't apply, change wording and options, or add questions. The template and other companies' pages don't change.",
                )}
              </p>
              <FormEditor
                doc={draft.form}
                onChange={(form) => patch({ form })}
                issues={page.issues.filter((i) => i.path.startsWith("/form") || i.path.startsWith("/steps")).map((i) => ({ ...i, path: i.path.replace(/^\/form/, "") }))}
                readOnly={!canEdit}
                onFocusStep={setFocusStep}
              />
            </Card>
          ) : null}

          {tab === "answers" ? <AnswersPanel hash={config.hash} canEdit={canEdit} /> : null}
        </fieldset>

        {config.url ? <CompanyPreview url={config.url} draft={previewDraft} /> : <Empty text={t("لا يوجد رابط للمعاينة.", "No link to preview.")} />}
      </div>

      <ConfirmModal
        open={resetting}
        onOpenChange={setResetting}
        tone="danger"
        title={t("استعادة النموذج من القالب؟", "Restore the form from the template?")}
        message={t("تُستبدل أسئلة هذه الصفحة بالقالب الحالي، وتضيع تعديلاتها. إجابات العميل المحفوظة تبقى.", "This page's questions are replaced by the current template and its edits are lost. Saved answers stay.")}
        confirmLabel={t("استعادة", "Restore")}
        loading={reset.isPending}
        onConfirm={() => reset.mutate()}
      />
    </>
  );
}

function SaveBadge({ state }: { state: SaveState }) {
  const map: Record<SaveState, { ar: string; en: string; tone: "success" | "warning" | "danger" | "info" | "neutral" }> = {
    saved: { ar: "محفوظ", en: "Saved", tone: "success" },
    dirty: { ar: "تعديلات غير محفوظة", en: "Unsaved", tone: "neutral" },
    saving: { ar: "جارٍ الحفظ…", en: "Saving…", tone: "info" },
    invalid: { ar: "يحتاج تصحيحًا", en: "Needs fixing", tone: "danger" },
    conflict: { ar: "تعارض", en: "Conflict", tone: "warning" },
    error: { ar: "تعذّر الحفظ", en: "Save failed", tone: "danger" },
  };
  const m = map[state];
  return <Badge def={{ label: { ar: m.ar, en: m.en }, tone: m.tone }} />;
}

function Issues({ issues }: { issues: { path: string; message: string }[] }) {
  if (!issues.length) return null;
  return (
    <ul className="nf-q__issues" role="alert">
      {issues.map((i, k) => (
        <li key={k}>
          {i.message} {i.path ? <span className="b2b-mono" dir="ltr">{i.path}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function TextField({ id, label, value, onChange, dir, help, multiline }: { id: string; label: string; value: string; onChange: (v: string) => void; dir?: string; help?: string; multiline?: boolean }) {
  return (
    <div className="ma-field es-field">
      <label className="ma-label" htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea id={id} className="ma-input es-input es-textarea" rows={3} value={value} dir={dir} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} className="ma-input es-input" value={value} dir={dir} onChange={(e) => onChange(e.target.value)} />
      )}
      {help ? <span className="ma-help">{help}</span> : null}
    </div>
  );
}

function CopyFields({ copy, onChange }: { copy: NeedsCopy; onChange: (c: NeedsCopy) => void }) {
  const t = useT();
  const f = (k: keyof NeedsCopy, label: string, multiline = false) => (
    <TextField id={`copy-${k}`} label={label} value={copy[k] ?? ""} multiline={multiline} onChange={(v) => onChange({ ...copy, [k]: v })} />
  );
  return (
    <>
      <h3 className="ne-h">{t("نصوص الصفحة", "Page text")}</h3>
      <div className="ne-grid">
        {f("hero_title", t("العنوان الرئيسي", "Headline"))}
        {f("hero_subtitle", t("السطر تحت العنوان", "Subheadline"))}
      </div>
      {f("intro", t("المقدمة", "Intro"), true)}
      <div className="ne-grid">
        {f("estimated_minutes", t("المدة التقديرية (دقائق)", "Estimated minutes"))}
        {f("privacy", t("سطر السرية", "Privacy line"))}
      </div>
      {f("thanks_title", t("عنوان الشكر", "Thank-you title"))}
      {f("thanks", t("نص الشكر بعد الإرسال", "Thank-you text"), true)}
    </>
  );
}

// ---------------------------------------------------------------- brand

function BrandPanel({
  brand,
  canEdit,
  onDraft,
  onLogo,
}: {
  brand: CompanyBrand;
  canEdit: boolean;
  onDraft: (d: BrandDraft, state: SaveState) => void;
  onLogo: (url: string | null) => void;
}) {
  const t = useT();
  const client = useQueryClient();
  const [logo, setLogo] = useState<string | null>(brand.logo_url);
  const [upload, setUpload] = useState<UploadItem[]>([]);
  const [contrast, setContrast] = useState(brand.contrast?.primary_on_white ?? null);
  const auto = useAutosave<BrandDraft>({
    initial: brandDraft(brand),
    revision: brand.revision,
    canEdit,
    save: async (d, base) => {
      const out = await crm.saveBrand(brand.brand_id, {
        base_revision: base,
        company: d.company.trim() || undefined,
        website: d.website.trim() || "",
        primary: d.primary || "",
        accent: d.accent || "",
        ink: d.ink || "",
        font: d.font,
      });
      setContrast(out.contrast?.primary_on_white ?? null);
      return out.revision;
    },
  });
  const d = auto.value;
  const set = (p: Partial<BrandDraft>) => auto.setValue({ ...d, ...p });
  useEffect(() => onDraft(d, auto.state), [d, auto.state, onDraft]);

  const after = (out: CompanyBrand) => {
    auto.bumpRevision(out.revision);
    setLogo(out.logo_url);
    onLogo(out.logo_url);
    void client.invalidateQueries({ queryKey: crmKeys.brands });
  };
  const uploadLogo = useMutation({
    mutationFn: (file: File) => crm.uploadBrandLogo(brand.brand_id, file),
    onMutate: (file) => setUpload([{ id: "logo", name: file.name, size: file.size, progress: 0.5, status: "uploading" }]),
    onSuccess: (out) => {
      setUpload([]);
      after(out);
      toast.success(t("رُفع الشعار", "Logo uploaded"));
    },
    onError: (error, file) => setUpload([{ id: "logo", name: file.name, size: file.size, progress: 0, status: "error", error: needsProblem(error)?.message ?? String(error) }]),
  });
  const removeLogo = useMutation({ mutationFn: () => crm.deleteBrandLogo(brand.brand_id), onSuccess: after });

  const lowContrast = HEX_RE.test(d.primary) && contrast !== null && contrast < 3;
  return (
    <Card title={t("هوية الشركة", "Company brand")}>
      <p className="b2b-muted ne-note">
        {t(
          "الهوية مشتركة بين كل صفحات هذه الشركة (العرض والتهيئة وتحليل الاحتياج). يبقى المرجاني من ماستري على الأزرار الرئيسية.",
          "The brand is shared by all this company's pages (offer, onboarding, needs). Mastery coral stays on the main buttons.",
        )}
      </p>
      {auto.conflict ? (
        <Alert kind="warning" title={t("عُدّلت الهوية من صفحة أخرى", "The brand changed elsewhere")}>
          <span className="ne-actions">
            <Button kind="soft" sm icon="refresh" label={t("تحميل الأحدث", "Load theirs")} onClick={() => void client.invalidateQueries({ queryKey: ["crm", "page-config"] })} />
            <Button kind="ghost" sm label={t("احتفظ بتعديلاتي", "Keep mine")} onClick={auto.keepMine} />
          </span>
        </Alert>
      ) : null}

      <div className="ne-logo">
        <div className="ne-logo__frame">{logo ? <img src={logo} alt={t("شعار الشركة", "Company logo")} /> : <span className="b2b-muted">{t("لا يوجد شعار", "No logo")}</span>}</div>
        <div className="ne-logo__side">
          <UploadZone
            accept="image/png,image/webp,image/jpeg"
            maxBytes={512 * 1024}
            disabled={!canEdit || uploadLogo.isPending}
            items={upload}
            onFiles={(files) => files[0] && uploadLogo.mutate(files[0])}
            onRemove={() => setUpload([])}
            labels={{
              title: t("ارفعوا شعار الشركة", "Upload the company logo"),
              hint: t("PNG أو WebP أو JPEG، حتى 512 KB. يُفضّل بخلفية شفافة.", "PNG, WebP or JPEG, up to 512 KB. Transparent background is best."),
              browse: t("اختيار ملف", "Choose file"),
              tooLarge: t("الملف أكبر من 512 KB", "Larger than 512 KB"),
              uploading: t("جارٍ الرفع…", "Uploading…"),
              reading: t("جارٍ القراءة…", "Reading…"),
              done: t("تم", "Done"),
              remove: t("إزالة", "Remove"),
              wrongType: t("PNG أو WebP أو JPEG فقط (لا SVG)", "PNG, WebP or JPEG only (no SVG)"),
            }}
          />
          {logo && canEdit ? <Button kind="ghost" sm icon="trash" label={t("حذف الشعار", "Remove logo")} onClick={() => removeLogo.mutate()} disabled={removeLogo.isPending} /> : null}
        </div>
      </div>

      <div className="ne-grid">
        <TextField id="b-company" label={t("اسم الشركة", "Company name")} value={d.company} onChange={(v) => set({ company: v })} />
        <TextField id="b-site" label={t("الموقع", "Website")} dir="ltr" value={d.website} onChange={(v) => set({ website: v })} />
      </div>
      <div className="ne-grid ne-grid--3">
        <ColorField id="b-primary" label={t("اللون الأساسي", "Primary")} value={d.primary} fallback="#FF6555" onChange={(v) => set({ primary: v })} help={t("فارغ = ألوان ماستري", "Empty = Mastery colours")} />
        <ColorField id="b-accent" label={t("لون ثانوي", "Accent")} value={d.accent} fallback={HEX_RE.test(d.primary) ? d.primary : "#FF6555"} onChange={(v) => set({ accent: v })} />
        <ColorField id="b-ink" label={t("لون الخلفية الداكنة", "Dark background")} value={d.ink} fallback="#17161B" onChange={(v) => set({ ink: v })} />
      </div>
      {lowContrast ? (
        <Alert kind="info" title={t(`تباين اللون الأساسي مع الأبيض ${contrast?.toFixed(1)}:1`, `Primary on white is ${contrast?.toFixed(1)}:1`)}>
          {t("نستخدمه للمساحات والزخارف، ونكتب النص فوقه بلون داكن ليبقى مقروءًا.", "We use it for fills and accents and put dark text on it so it stays readable.")}
        </Alert>
      ) : null}
      <label className="ma-field es-field">
        <span className="ma-label">{t("الخط", "Font")}</span>
        <select className="ma-input es-input" value={d.font} onChange={(e) => set({ font: e.target.value })}>
          {Object.entries(FONT_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <span className="ma-help">{t("خطوط مجانية فقط؛ خط الشركة المرخّص لا يُحمّل.", "Free fonts only; a company's licensed font isn't loaded.")}</span>
      </label>
      <Issues issues={auto.issues} />
      {auto.state === "error" ? <Alert kind="danger" title={t("تعذّر حفظ الهوية", "Couldn't save the brand")}>{auto.failure}</Alert> : null}
    </Card>
  );
}

function LinkBrand({ onLink }: { onLink: (id: string) => Promise<unknown> }) {
  const t = useT();
  const brands = useQuery({ queryKey: crmKeys.brands, queryFn: crm.brands });
  const [id, setId] = useState("");
  const link = useMutation({ mutationFn: () => onLink(id) });
  const items = brands.data?.items ?? [];
  return (
    <Card title={t("هوية الشركة", "Company brand")}>
      <p className="b2b-muted ne-note">
        {t("هذه الصفحة بألوان ماستري. اربطوها بهوية شركة موجودة (تُنشأ الهوية مع أول نموذج تحليل احتياج للشركة).", "This page uses Mastery colours. Link it to an existing company brand (a brand is made with the company's first needs page).")}
      </p>
      {brands.isLoading ? <Loading /> : <ErrorAlert error={brands.error} />}
      {items.length ? (
        <div className="ne-actions">
          <select className="ma-input es-input" value={id} onChange={(e) => setId(e.target.value)} aria-label={t("الهوية", "Brand")}>
            <option value="">{t("اختيار هوية…", "Choose a brand…")}</option>
            {items.map((b) => <option key={b.brand_id} value={b.brand_id}>{b.company}</option>)}
          </select>
          <Button kind="primary" sm icon="link" label={t("ربط", "Link")} disabled={!id || link.isPending} onClick={() => link.mutate()} />
        </div>
      ) : brands.data ? (
        <Empty text={t("لا توجد هويات بعد.", "No brands yet.")} />
      ) : null}
      <ErrorAlert error={link.error} />
    </Card>
  );
}

// ---------------------------------------------------------------- answers

function AnswersPanel({ hash, canEdit }: { hash: string; canEdit: boolean }) {
  const t = useT();
  const client = useQueryClient();
  const [reopening, setReopening] = useState(false);
  const answers = useQuery({ queryKey: crmKeys.needsAnswers(hash), queryFn: () => crm.needsAnswers(hash), refetchInterval: 30_000 });
  const reopen = useMutation({
    mutationFn: () => crm.reopenNeeds(hash),
    onSuccess: () => {
      setReopening(false);
      toast.success(t("فُتح النموذج للتعديل", "The form is open again"), t("يستطيع العميل التعديل والإرسال من جديد.", "The company can edit and submit again."));
      void client.invalidateQueries({ queryKey: crmKeys.needsAnswers(hash) });
      void client.invalidateQueries({ queryKey: crmKeys.pages });
    },
  });
  const exportCsv = useMutation({
    mutationFn: () => crm.needsExport(hash),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `needs-${hash}.csv`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });

  if (answers.isLoading) return <Loading />;
  const a = answers.data;
  if (!a) return <ErrorAlert error={answers.error} />;
  const status =
    a.status === "submitted"
      ? { ar: "أُرسل", en: "Submitted", tone: "success" as const }
      : a.status === "draft"
        ? { ar: "قيد التعبئة", en: "In progress", tone: "info" as const }
        : { ar: "لم يبدأ", en: "Not started", tone: "neutral" as const };
  return (
    <Card
      title={t("إجابات الشركة", "The company's answers")}
      actions={
        <span className="ne-actions">
          <Button kind="ghost" sm icon="download" label={t("Excel (CSV)", "Excel (CSV)")} onClick={() => exportCsv.mutate()} disabled={exportCsv.isPending || a.status === "new"} />
          <Button kind="ghost" sm icon="file" label={t("طباعة / PDF", "Print / PDF")} onClick={() => printAnswers(a)} disabled={a.status === "new"} />
          {canEdit && a.status === "submitted" ? <Button kind="soft" sm icon="refresh" label={t("إعادة فتح", "Reopen")} onClick={() => setReopening(true)} /> : null}
        </span>
      }
    >
      <div className="ne-status">
        <Badge def={{ label: { ar: status.ar, en: status.en }, tone: status.tone }} />
        <span className="pg-progress">
          <span className="pg-progress__bar"><span style={{ width: `${a.progress_pct}%` }} /></span>
          <span className="ma-num">{formatNumber(a.progress_pct)}٪</span>
        </span>
        {a.respondent_name ? <span>{a.respondent_name}</span> : null}
        {a.respondent_email ? <span className="b2b-mono" dir="ltr">{a.respondent_email}</span> : null}
        {a.submitted_at ? <span className="b2b-muted">{t("أُرسل", "Submitted")} {formatDateTime(a.submitted_at)}</span> : a.updated_at ? <span className="b2b-muted">{t("آخر حفظ", "Last saved")} {formatDateTime(a.updated_at)}</span> : null}
      </div>
      <ErrorAlert error={exportCsv.error ?? reopen.error} />

      <ol className="ne-steps">
        {a.steps.map((s) => (
          <li key={s.id} className={s.total && s.answered === s.total ? "is-done" : s.answered ? "is-started" : undefined}>
            <span>{s.title}</span>
            <span className="ma-num b2b-muted">
              {formatNumber(s.answered)}/{formatNumber(s.total)}
            </span>
          </li>
        ))}
      </ol>

      {a.sections.length ? (
        a.sections.map((block, k) => (
          <section key={k} className="ne-answers">
            <h3 className="ne-h">
              <span className="nf-step__no">{block.section}</span> {block.title}
            </h3>
            <dl>
              {block.items.map((item, j) => (
                <div key={j}>
                  <dt>{item.label}</dt>
                  <dd>{item.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))
      ) : (
        <Empty text={t("لا توجد إجابات بعد.", "No answers yet.")} />
      )}

      <ConfirmModal
        open={reopening}
        onOpenChange={setReopening}
        title={t("إعادة فتح النموذج؟", "Reopen the form?")}
        message={t("يستطيع العميل تعديل إجاباته وإرسالها من جديد، ويصل إشعار جديد عند الإرسال.", "The company can change its answers and submit again; a new notice comes on submit.")}
        confirmLabel={t("إعادة فتح", "Reopen")}
        loading={reopen.isPending}
        onConfirm={() => reopen.mutate()}
      />
    </Card>
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** A clean printable page of the answers (save as PDF from the print dialog). */
function printAnswers(a: NeedsAnswers) {
  const win = window.open("", "_blank", "noopener=no,width=900,height=1000");
  if (!win) return;
  const sections = a.sections
    .map(
      (b) =>
        `<h2>${esc(b.section)} — ${esc(b.title)}</h2><table>${b.items.map((i) => `<tr><th>${esc(i.label)}</th><td>${esc(i.value)}</td></tr>`).join("")}</table>`,
    )
    .join("");
  win.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(`تحليل الاحتياج — ${a.company ?? a.hash}`)}</title>
<style>body{font-family:system-ui,"Segoe UI",Tahoma,sans-serif;margin:32px;color:#17161b;line-height:1.7}h1{font-size:22px;margin:0 0 4px}p{margin:0 0 20px;color:#555}
h2{font-size:15px;margin:24px 0 8px;padding-bottom:4px;border-bottom:2px solid #17161b}table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:start;vertical-align:top;padding:6px 8px;border-bottom:1px solid #ddd}th{width:45%;font-weight:600;color:#333}td{unicode-bidi:plaintext}@page{margin:16mm}</style></head>
<body><h1>${esc(`نموذج تحليل الاحتياج — ${a.company ?? ""}`)}</h1><p>${esc([a.respondent_name, a.respondent_email, a.submitted_at ? `أُرسل ${formatDateTime(a.submitted_at)}` : `${a.progress_pct}٪`].filter(Boolean).join(" · "))}</p>${sections}</body></html>`);
  win.document.close();
  win.focus();
  win.setTimeout(() => win.print(), 300);
}

// ---------------------------------------------------------------- preview

/**
 * The company page in a frame with `?ma_preview=1`: it takes the unsaved draft by postMessage
 * (this origin only), never saves, counts no view and doesn't submit.
 */
function CompanyPreview({ url, draft }: { url: string; draft: unknown }) {
  const t = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [ready, setReady] = useState(false);
  const [nonce, setNonce] = useState(0);
  const origin = useMemo(() => new URL(url).origin, [url]);
  const src = `${url}${url.includes("?") ? "&" : "?"}ma_preview=1`;
  const body = JSON.stringify(draft);

  const send = useCallback(() => {
    frame.current?.contentWindow?.postMessage({ type: "ma-company-page-preview", draft: JSON.parse(body) }, origin);
  }, [body, origin]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return;
      if ((event.data as { type?: string } | null)?.type === "ma-company-page-preview-ready") {
        setReady(true);
        send();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [send, origin]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(send, 250);
    return () => window.clearTimeout(timer);
  }, [ready, send]);

  return (
    <aside className="es-preview st-preview" aria-label={t("معاينة الصفحة", "Page preview")}>
      <div className="st-preview__bar">
        <strong>{t("معاينة مباشرة", "Live preview")}</strong>
        <span className="b2b-muted">{ready ? t("تعرض تعديلاتك فورًا", "Shows your edits at once") : t("جارٍ التحميل…", "Loading…")}</span>
        <span className="st-preview__tools">
          <Seg
            value={device}
            onChange={setDevice}
            label={t("الجهاز", "Device")}
            options={[{ value: "desktop", label: t("حاسوب", "Desktop") }, { value: "mobile", label: t("جوال", "Mobile") }]}
          />
          <IconButton icon="refresh" label={t("إعادة تحميل", "Reload")} onClick={() => { setReady(false); setNonce((n) => n + 1); }} />
        </span>
      </div>
      <div className="st-preview__stage" data-device={device}>
        <iframe
          key={nonce}
          ref={frame}
          title={t("معاينة الصفحة", "Page preview")}
          src={src}
          sandbox="allow-scripts allow-same-origin"
          referrerPolicy="no-referrer"
          onLoad={() => window.setTimeout(send, 50)}
        />
      </div>
      <p className="b2b-muted st-preview__note">{t("المعاينة لا تحفظ إجابات ولا تُحتسب زيارة.", "The preview saves no answers and counts no visit.")}</p>
    </aside>
  );
}
