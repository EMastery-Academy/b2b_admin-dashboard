import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, ErrorAlert, IconButton, Loading, PageHead } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { settingsKeys, siteConfig, type SiteConfig, type SiteConfigOut, type SitePixels, type SiteSection } from "@/lib/api/settings";
import { useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { Seg } from "@/features/crm/ui";

/** Landing runtime config: tracking pixel IDs and the order / visibility of the home sections. */
export default function SitePage() {
  const t = useT();
  const query = useQuery({ queryKey: settingsKeys.site, queryFn: siteConfig.get, refetchOnWindowFocus: false });
  if (query.isLoading) return <Loading />;
  if (!query.data)
    return (
      <>
        <PageHead title={t("صفحة الهبوط", "Landing site")} />
        <ErrorAlert error={query.error} />
      </>
    );
  return <SiteForm key={query.dataUpdatedAt} data={query.data} />;
}

const splitIds = (text: string) => text.split(/[\s,،]+/).map((x) => x.trim()).filter(Boolean);

function defaultsOf(data: SiteConfigOut): SiteSection[] {
  return data.sections.map((s) => ({ key: s.key, visible: s.default_visible }));
}

/** The saved order with every known section present (unlisted ones follow with their default). */
function fullSections(data: SiteConfigOut): SiteSection[] {
  const saved = data.config?.sections;
  if (!saved) return defaultsOf(data);
  const known = new Set(data.sections.map((s) => s.key));
  const listed = saved.filter((s) => known.has(s.key));
  const rest = defaultsOf(data).filter((s) => !listed.some((l) => l.key === s.key));
  return [...listed, ...rest];
}

function SiteForm({ data }: { data: SiteConfigOut }) {
  const t = useT();
  const client = useQueryClient();
  const canEdit = useCan("site.edit");
  const pixels0 = data.config?.pixels ?? null;
  const [pixelMode, setPixelMode] = useState<"build" | "custom">(pixels0 ? "custom" : "build");
  const [meta, setMeta] = useState((pixels0?.meta ?? []).join(", "));
  const [gtag, setGtag] = useState((pixels0?.gtag ?? []).join(", "));
  const [ac, setAc] = useState(pixels0?.ac_account_id ?? "");
  const [sectionMode, setSectionMode] = useState<"build" | "custom">(data.config?.sections ? "custom" : "build");
  const [sections, setSections] = useState<SiteSection[]>(fullSections(data));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const touch = <A,>(fn: (a: A) => void) => (a: A) => {
    fn(a);
    setDirty(true);
  };

  const labels = Object.fromEntries(data.sections.map((s) => [s.key, s]));
  const config: SiteConfig = {
    pixels: pixelMode === "custom" ? ({ meta: splitIds(meta), gtag: splitIds(gtag).map((g) => g.toUpperCase()), ac_account_id: ac.trim() || null } satisfies SitePixels) : null,
    sections: sectionMode === "custom" ? sections : null,
  };

  const save = useMutation({
    mutationFn: () => siteConfig.save(config, data.revision),
    onSuccess: () => {
      toast.success(t("حُفظت إعدادات الموقع", "Site config saved"), t("تصل للزوار خلال دقيقة إلى دقيقتين.", "Visitors get it within a minute or two."));
      setErrors([]);
      void client.invalidateQueries({ queryKey: settingsKeys.site });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 422) {
        const d = error.details.detail as { errors?: string[] } | undefined;
        setErrors(d?.errors ?? [error.message]);
      }
    },
  });
  const conflict = save.error instanceof ApiError && save.error.status === 409;

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= sections.length) return;
    const next = [...sections];
    [next[i], next[j]] = [next[j], next[i]];
    setSections(next);
    setDirty(true);
  };
  const bookingHidden = sectionMode === "custom" && sections.some((s) => s.key === "booking" && !s.visible);

  return (
    <>
      <PageHead
        title={t("صفحة الهبوط", "Landing site")}
        sub={
          data.revision
            ? t(`آخر حفظ ${formatDateTime(data.updated_at)} · ${data.updated_by ?? ""}`, `Last saved ${formatDateTime(data.updated_at)} · ${data.updated_by ?? ""}`)
            : t("تستخدم الصفحة إعدادات البناء الافتراضية.", "The landing uses its build defaults.")
        }
        actions={
          canEdit ? (
            <div className="b2b-toolbar" style={{ margin: 0 }}>
              {dirty ? <span className="es-save" data-state="dirty">{t("تعديلات غير محفوظة", "Unsaved changes")}</span> : null}
              <Button kind="primary" icon="check" label={t("حفظ", "Save")} disabled={!dirty || save.isPending} onClick={() => save.mutate()} />
            </div>
          ) : null
        }
      />
      {!canEdit ? <Alert kind="info" title={t("عرض فقط", "View only")} /> : null}
      {conflict ? (
        <Alert kind="warning" title={t("عدّل شخص آخر الإعدادات", "Someone else changed the config")}>
          <Button kind="soft" sm label={t("تحميل الأحدث", "Load latest")} onClick={() => void client.invalidateQueries({ queryKey: settingsKeys.site })} />
        </Alert>
      ) : (
        <ErrorAlert error={save.error && !(save.error instanceof ApiError && save.error.status === 422) ? save.error : null} />
      )}
      {errors.length ? (
        <ul className="es-errors" role="alert">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
      ) : null}

      <fieldset disabled={!canEdit} className="es-fieldset">
        <Card
          title={t("بكسلات التتبع", "Tracking pixels")}
          actions={
            <Seg
              value={pixelMode}
              onChange={touch(setPixelMode)}
              label={t("مصدر البكسلات", "Pixel source")}
              options={[{ value: "build", label: t("إعدادات البناء", "Build defaults") }, { value: "custom", label: t("مخصص", "Custom") }]}
            />
          }
        >
          {pixelMode === "build" ? (
            <p className="b2b-muted">{t("تُستخدم المعرّفات المضبوطة وقت بناء الصفحة (متغيرات VITE_*).", "The IDs set when the landing was built (VITE_* variables) are used.")}</p>
          ) : (
            <div className="es-fieldset">
              <p className="b2b-muted">{t("تحل هذه القيم محل إعدادات البناء. ترك قائمة فارغة يوقف ذلك البكسل.", "These replace the build IDs. An empty list turns that pixel off.")}</p>
              <div className="es-row es-row--2">
                <div className="ma-field es-field">
                  <label className="ma-label" htmlFor="px-meta">Meta Pixel</label>
                  <input id="px-meta" className="ma-input es-input" dir="ltr" value={meta} onChange={(e) => touch(setMeta)(e.target.value)} placeholder="1234567890123456" />
                  <span className="ma-help">{t("أرقام، افصل بين أكثر من معرّف بفاصلة", "Digits; separate several with commas")}</span>
                </div>
                <div className="ma-field es-field">
                  <label className="ma-label" htmlFor="px-gtag">Google tag</label>
                  <input id="px-gtag" className="ma-input es-input" dir="ltr" value={gtag} onChange={(e) => touch(setGtag)(e.target.value)} placeholder="G-XXXXXXXXXX, AW-123456789" />
                  <span className="ma-help">G- / AW- / GT- / DC-</span>
                </div>
              </div>
              <div className="ma-field es-field" style={{ maxWidth: 320 }}>
                <label className="ma-label" htmlFor="px-ac">ActiveCampaign site tracking</label>
                <input id="px-ac" className="ma-input es-input" dir="ltr" inputMode="numeric" value={ac} onChange={(e) => touch(setAc)(e.target.value)} placeholder={t("رقم الحساب", "Account id")} />
              </div>
            </div>
          )}
        </Card>

        <Card
          className="b2b-section"
          title={t("أقسام الصفحة الرئيسية", "Home page sections")}
          actions={
            <Seg
              value={sectionMode}
              onChange={(v) => {
                setSectionMode(v);
                if (v === "custom" && !data.config?.sections) setSections(defaultsOf(data));
                setDirty(true);
              }}
              label={t("مصدر الأقسام", "Section source")}
              options={[{ value: "build", label: t("إعدادات البناء", "Build defaults") }, { value: "custom", label: t("مخصص", "Custom") }]}
            />
          }
        >
          <p className="b2b-muted">
            {t(
              "الترتيب تحت البطاقة الرئيسية. محركات البحث ترى ترتيب البناء دائمًا، والتغيير يظهر للزوار بعد تحميل الصفحة.",
              "Order below the hero. Search engines always see the build order; visitors see the change once the page loads.",
            )}
          </p>
          {bookingHidden ? <Alert kind="warning" title={t("قسم الحجز مخفي: لن يتمكن الزوار من حجز جلسة من الصفحة الرئيسية.", "Booking is hidden: visitors can't book from the home page.")} /> : null}
          <ol className="es-blocklist">
            {(sectionMode === "custom" ? sections : defaultsOf(data)).map((s, i, list) => {
              const info = labels[s.key];
              const changed = info && s.visible !== info.default_visible;
              return (
                <li key={s.key} className="es-block">
                  <div className="es-block__head">
                    <span className="es-block__toggle" style={{ cursor: "default" }}>
                      <span className="es-block__type">{i + 1}. {info?.label ?? s.key}</span>
                      <span className="b2b-mono b2b-muted">{s.key}</span>
                      <Badge def={s.visible ? { label: { ar: "ظاهر", en: "Shown" }, tone: "success" } : { label: { ar: "مخفي", en: "Hidden" }, tone: "neutral" }} />
                      {changed ? <span className="es-chip">{t("مختلف عن البناء", "differs from build")}</span> : null}
                    </span>
                    {sectionMode === "custom" ? (
                      <span className="es-block__tools">
                        <IconButton icon={s.visible ? "eyeOff" : "eye"} label={s.visible ? t("إخفاء", "Hide") : t("إظهار", "Show")} onClick={() => { setSections(list.map((x, k) => (k === i ? { ...x, visible: !x.visible } : x))); setDirty(true); }} />
                        <IconButton icon="up" label={t("لأعلى", "Move up")} onClick={() => move(i, -1)} disabled={i === 0} />
                        <IconButton icon="down" label={t("لأسفل", "Move down")} onClick={() => move(i, 1)} disabled={i === list.length - 1} />
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      </fieldset>
    </>
  );
}
