import { useCallback, useEffect, useRef, useState } from "react";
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

      <div className="es-layout">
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
      <LandingPreview config={config} />
      </div>
    </>
  );
}

/**
 * The landing in a frame, showing the unsaved draft. The page (demo1) runs in preview mode with
 * `?ma_preview=1`: it takes drafts by postMessage from this origin only, keeps them in memory and
 * sends no pixels or tracking. Until demo1's main branch has preview mode, the frame shows a
 * preview deployment (VITE_LANDING_PREVIEW_URL).
 */
const PREVIEW_URL = ((import.meta.env.VITE_LANDING_PREVIEW_URL as string | undefined) || "https://site-preview.mastery-b2b-sales.pages.dev").replace(/\/+$/, "");
const PREVIEW_ORIGIN = new URL(PREVIEW_URL).origin;

function LandingPreview({ config }: { config: SiteConfig }) {
  const t = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [ready, setReady] = useState(false);
  const [nonce, setNonce] = useState(0);
  const body = JSON.stringify({ configured: true, pixels: config.pixels, sections: config.sections, updated_at: null });

  const send = useCallback(() => {
    frame.current?.contentWindow?.postMessage({ type: "ma-site-config-preview", config: JSON.parse(body) }, PREVIEW_ORIGIN);
  }, [body]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== PREVIEW_ORIGIN || event.source !== frame.current?.contentWindow) return;
      if ((event.data as { type?: string } | null)?.type === "ma-site-preview-ready") {
        setReady(true);
        send();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [send]);

  // Every edit reaches the frame (debounced so typing an ID doesn't re-render the page per key).
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(send, 250);
    return () => window.clearTimeout(timer);
  }, [ready, send]);

  return (
    <aside className="es-preview st-preview" aria-label={t("معاينة صفحة الهبوط", "Landing preview")}>
      <div className="st-preview__bar">
        <strong>{t("معاينة مباشرة", "Live preview")}</strong>
        <span className="b2b-muted">{ready ? t("تعرض تعديلاتك قبل الحفظ", "Shows your edits before saving") : t("جارٍ التحميل…", "Loading…")}</span>
        <span className="st-preview__tools">
          <Seg
            value={device}
            onChange={setDevice}
            label={t("الجهاز", "Device")}
            options={[{ value: "desktop", label: t("حاسوب", "Desktop") }, { value: "mobile", label: t("جوال", "Mobile") }]}
          />
          <IconButton icon="refresh" label={t("إعادة تحميل", "Reload")} onClick={() => { setReady(false); setNonce((n) => n + 1); }} />
          <a className="ma-btn ma-btn--ghost ma-btn--sm" href={PREVIEW_URL} target="_blank" rel="noreferrer">{t("فتح", "Open")}</a>
        </span>
      </div>
      <div className="st-preview__stage" data-device={device}>
        <iframe
          key={nonce}
          ref={frame}
          title={t("معاينة صفحة الهبوط", "Landing preview")}
          src={`${PREVIEW_URL}/?ma_preview=1`}
          sandbox="allow-scripts allow-same-origin"
          referrerPolicy="no-referrer"
          onLoad={() => window.setTimeout(send, 50)}
        />
      </div>
      <p className="b2b-muted st-preview__note">
        {t("الأقسام تُطبّق في المعاينة فورًا. البكسلات لا تُحمّل في المعاينة.", "Sections apply in the preview at once. Pixels never load in the preview.")}
      </p>
    </aside>
  );
}
