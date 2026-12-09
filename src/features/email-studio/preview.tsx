import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { ErrorAlert, Loading } from "@/components/ui/kit";
import { emails, type EmailDoc, type Sample } from "@/lib/api/emails";
import { useT } from "@/lib/i18n";
import { Seg } from "@/features/crm/ui";
import { forceScheme, useDebounced } from "./util";

/** Live preview of the document being edited: rendered by the backend with sample values. */
export function PreviewPane({ templateKey, doc }: { templateKey: string; doc: EmailDoc }) {
  const t = useT();
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [scheme, setScheme] = useState<"light" | "dark">("light");
  const [sample, setSample] = useState<Sample>("lead");
  const [tab, setTab] = useState<"html" | "text">("html");
  const debounced = useDebounced(doc, 400);
  const preview = useQuery({
    queryKey: ["emails", "preview", templateKey, JSON.stringify(debounced), sample],
    queryFn: () => emails.preview(templateKey, debounced, sample),
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 60_000,
  });
  const data = preview.data;

  return (
    <section className="es-preview" aria-label={t("المعاينة", "Preview")}>
      <div className="es-preview__bar">
        <Seg value={tab} onChange={setTab} label={t("نوع المعاينة", "Preview type")} options={[{ value: "html", label: t("التصميم", "Design") }, { value: "text", label: t("نص عادي", "Plain text") }]} />
        <Seg value={device} onChange={setDevice} label={t("الجهاز", "Device")} options={[{ value: "desktop", label: t("حاسوب", "Desktop") }, { value: "mobile", label: t("جوال", "Mobile") }]} />
        <Seg value={scheme} onChange={setScheme} label={t("الوضع", "Scheme")} options={[{ value: "light", label: t("فاتح", "Light") }, { value: "dark", label: t("داكن", "Dark") }]} />
        <Seg value={sample} onChange={setSample} label={t("بيانات تجريبية", "Sample data")} options={[{ value: "lead", label: t("عميل محتمل", "Lead") }, { value: "deal", label: t("صفقة", "Deal") }]} />
        {preview.isFetching ? <span className="b2b-muted" aria-live="polite">{t("يحدّث…", "Updating…")}</span> : null}
      </div>
      {data ? (
        <div className="es-inbox">
          <div className="es-inbox__subject" dir="auto">{data.subject}</div>
          {data.preheader ? <div className="es-inbox__pre b2b-muted" dir="auto">{data.preheader}</div> : null}
        </div>
      ) : null}
      {preview.isError ? <ErrorAlert error={preview.error} title={t("تعذّرت المعاينة: صحّح الأخطاء", "Preview failed: fix the errors")} /> : null}
      {!data && preview.isPending ? <Loading /> : null}
      {data ? (
        tab === "html" ? (
          <div className="es-frame" data-device={device} data-scheme={scheme}>
            <iframe
              title={t("معاينة البريد", "Email preview")}
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              srcDoc={forceScheme(data.html, scheme)}
            />
          </div>
        ) : (
          <pre className="es-text" dir="auto">{data.text}</pre>
        )
      ) : null}
    </section>
  );
}
