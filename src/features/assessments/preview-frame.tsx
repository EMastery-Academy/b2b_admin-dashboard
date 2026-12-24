import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { IconButton } from "@/components/ui/kit";
import { Seg } from "@/features/crm/ui";
import type { AssessmentDraft } from "@/lib/api/assessments";
import { useT } from "@/lib/i18n";
import type { PreviewScreen } from "./draft";

/**
 * The site's own assessment screens in a frame, showing the unsaved draft (posted to that origin
 * only). It saves nothing, sends nothing and counts no visit.
 */
export function PreviewFrame({ siteUrl, draft, screen }: { siteUrl: string; draft: AssessmentDraft; screen: PreviewScreen & { seq: number } }) {
  const t = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("mobile");
  const [ready, setReady] = useState(false);
  const [late, setLate] = useState(false);
  const [nonce, setNonce] = useState(0);
  const origin = useMemo(() => new URL(siteUrl).origin, [siteUrl]);

  const send = useCallback(() => {
    frame.current?.contentWindow?.postMessage({ type: "ma-assessment-preview", draft, screen }, origin);
  }, [draft, screen, origin]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return;
      if ((event.data as { type?: string } | null)?.type !== "ma-assessment-preview-ready") return;
      setReady(true);
      setLate(false);
      send();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [send, origin]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(send, 150);
    return () => window.clearTimeout(timer);
  }, [ready, send]);

  useEffect(() => {
    if (ready) return;
    const timer = window.setTimeout(() => setLate(true), 12_000);
    return () => window.clearTimeout(timer);
  }, [ready, nonce]);

  return (
    <aside className="es-preview st-preview" aria-label={t("معاينة التقييم", "Assessment preview")}>
      <div className="st-preview__bar">
        <strong>{t("معاينة مباشرة", "Live preview")}</strong>
        <span className="b2b-muted" role="status">
          {ready ? t("تعرض تعديلاتك فورًا", "Shows your edits at once") : late ? t("الموقع لم يستجب. أعد التحميل.", "The site did not answer. Reload it.") : t("جارٍ التحميل…", "Loading…")}
        </span>
        <span className="st-preview__tools">
          <Seg
            value={device}
            onChange={setDevice}
            label={t("الجهاز", "Device")}
            options={[{ value: "mobile", label: t("جوال", "Mobile") }, { value: "desktop", label: t("حاسوب", "Desktop") }]}
          />
          <IconButton icon="refresh" label={t("إعادة تحميل", "Reload")} onClick={() => { setReady(false); setLate(false); setNonce((n) => n + 1); }} />
        </span>
      </div>
      <div className="st-preview__stage" data-device={device}>
        <iframe
          key={nonce}
          ref={frame}
          title={t("معاينة التقييم", "Assessment preview")}
          src={`${origin}/assessments?ma_preview=1`}
          sandbox="allow-scripts allow-same-origin allow-forms"
          referrerPolicy="no-referrer"
        />
      </div>
      <p className="b2b-muted st-preview__note">{t("النتيجة هنا مثال بدرجة من وسط المستوى. المعاينة لا تحفظ إجابات ولا تُحتسب زيارة.", "The result here is an example with a score from the middle of the level. The preview saves no answers and counts no visit.")}</p>
    </aside>
  );
}
