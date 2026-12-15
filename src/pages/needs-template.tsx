import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { toast } from "@/components/ui/toast";
import { crm, crmKeys, type NeedsDoc, type NeedsTemplate } from "@/lib/api/crm";
import { useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useAutosave } from "@/features/needs/autosave";
import { FormEditor } from "@/features/needs/form-editor";

/** The needs-analysis form new pages copy. Editing it never changes pages already made. */
export default function NeedsTemplatePage() {
  const t = useT();
  const template = useQuery({ queryKey: crmKeys.needsTemplate, queryFn: crm.needsTemplate, staleTime: Infinity, refetchOnWindowFocus: false });
  if (template.isLoading) return <Loading />;
  if (!template.data)
    return (
      <>
        <PageHead title={t("قالب نموذج تحليل الاحتياج", "Needs form template")} back={{ href: "/pages", label: t("صفحات الشركات", "Company pages") }} />
        <ErrorAlert error={template.error} />
      </>
    );
  return <TemplateEditor key={template.dataUpdatedAt} template={template.data} />;
}

function TemplateEditor({ template }: { template: NeedsTemplate }) {
  const t = useT();
  const client = useQueryClient();
  const canEdit = useCan("pages.manage");
  const [resetting, setResetting] = useState(false);
  const [custom, setCustom] = useState(template.custom);
  const auto = useAutosave<NeedsDoc>({
    initial: template.doc,
    revision: template.revision,
    canEdit,
    save: async (doc, base) => (await crm.saveNeedsTemplate(doc, base)).revision,
    onSaved: () => setCustom(true),
  });
  const reset = useMutation({
    mutationFn: crm.resetNeedsTemplate,
    onSuccess: (out) => {
      auto.adopt(out.doc, out.revision);
      setCustom(out.custom);
      setResetting(false);
      toast.info(t("عاد القالب إلى نسخة ماستري الأصلية", "Back to Mastery's original template"));
      void client.invalidateQueries({ queryKey: crmKeys.needsTemplate });
    },
  });

  const state = auto.state;
  return (
    <>
      <PageHead
        title={t("قالب نموذج تحليل الاحتياج", "Needs form template")}
        sub={t("تنسخه كل صفحة تحليل احتياج جديدة. تعديله لا يغيّر الصفحات الموجودة.", "Every new needs page copies it. Editing it doesn't change existing pages.")}
        back={{ href: "/pages", label: t("صفحات الشركات", "Company pages") }}
        status={
          <Badge
            def={
              state === "saved"
                ? { label: { ar: "محفوظ", en: "Saved" }, tone: "success" }
                : state === "invalid"
                  ? { label: { ar: "يحتاج تصحيحًا", en: "Needs fixing" }, tone: "danger" }
                  : state === "conflict"
                    ? { label: { ar: "تعارض", en: "Conflict" }, tone: "warning" }
                    : { label: { ar: "جارٍ الحفظ…", en: "Saving…" }, tone: "info" }
            }
          />
        }
        actions={canEdit && custom ? <Button kind="ghost" sm icon="refresh" label={t("استعادة الأصل", "Restore original")} onClick={() => setResetting(true)} /> : null}
      />
      {template.updated_at && custom ? (
        <p className="b2b-muted ne-note">
          {t("آخر تعديل", "Last edited")} {formatDateTime(template.updated_at)} {template.updated_by ? `· ${template.updated_by.replace(/^admin:/, "")}` : ""}
        </p>
      ) : null}
      {auto.conflict ? (
        <Alert kind="warning" title={t("عدّل شخص آخر القالب", "Someone else changed the template")}>
          <span className="ne-actions">
            <Button kind="soft" sm icon="refresh" label={t("تحميل الأحدث", "Load theirs")} onClick={() => void client.invalidateQueries({ queryKey: crmKeys.needsTemplate })} />
            <Button kind="ghost" sm label={t("احتفظ بتعديلاتي", "Keep mine")} onClick={auto.keepMine} />
          </span>
        </Alert>
      ) : null}
      {state === "error" ? <Alert kind="danger" title={t("تعذّر الحفظ", "Couldn't save")}>{auto.failure}</Alert> : null}
      <Card>
        <FormEditor
          doc={auto.value}
          onChange={auto.setValue}
          issues={auto.issues.map((i) => ({ ...i, path: i.path.replace(/^\/doc/, "") }))}
          readOnly={!canEdit}
        />
      </Card>
      <ConfirmModal
        open={resetting}
        onOpenChange={setResetting}
        tone="danger"
        title={t("استعادة القالب الأصلي؟", "Restore the original template?")}
        message={t("تُحذف تعديلات القالب وتعود الأسئلة كما في نموذج ماستري. الصفحات الموجودة لا تتغير.", "Template edits are removed and the questions go back to Mastery's form. Existing pages don't change.")}
        confirmLabel={t("استعادة", "Restore")}
        loading={reset.isPending}
        onConfirm={() => reset.mutate()}
      />
    </>
  );
}
