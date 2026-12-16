import { useMutation } from "@tanstack/react-query";

import { Button, ErrorAlert } from "@/components/ui/kit";
import { crm, type NeedsExportFormat, type NeedsPick } from "@/lib/api/crm";
import { useT } from "@/lib/i18n";

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** PDF + Excel of one version (default: the latest), server-built in the company's brand. */
export function NeedsExportButtons({ hash, pick, compact = false }: { hash: string; pick?: NeedsPick | null; compact?: boolean }) {
  const t = useT();
  const run = useMutation({
    mutationFn: (format: NeedsExportFormat) => crm.needsExport(hash, format, pick),
    onSuccess: ({ blob, filename }) => save(blob, filename),
  });
  const busy = run.isPending ? run.variables : null;
  return (
    <>
      <Button
        kind="ghost"
        sm
        icon="file"
        label={busy === "pdf" ? t("جارٍ التجهيز…", "Preparing…") : compact ? "PDF" : t("تحميل PDF", "Download PDF")}
        onClick={() => run.mutate("pdf")}
        disabled={run.isPending}
      />
      <Button
        kind="ghost"
        sm
        icon="download"
        label={busy === "xlsx" ? t("جارٍ التجهيز…", "Preparing…") : compact ? "Excel" : t("تحميل Excel", "Download Excel")}
        onClick={() => run.mutate("xlsx")}
        disabled={run.isPending}
      />
      {run.error ? <ErrorAlert error={run.error} /> : null}
    </>
  );
}
