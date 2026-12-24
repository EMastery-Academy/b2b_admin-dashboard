import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { Button, ErrorAlert } from "@/components/ui/kit";
import { Modal } from "@/components/ui/modal";
import { needsProblem } from "@/features/needs/autosave";
import { assessmentKeys, assessments, type AssessmentRow } from "@/lib/api/assessments";
import { useT } from "@/lib/i18n";
import { SLUG } from "./team-settings";

/** Mount it while open: each opening starts clean. */
export function CreateAssessmentModal({ rows, onClose }: { rows: AssessmentRow[]; onClose: () => void }) {
  const t = useT();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [from, setFrom] = useState("");
  const create = useMutation({
    mutationFn: () => assessments.create({ title: title.trim(), slug, copy_from: from || undefined }),
    onSuccess: (out) => {
      client.setQueryData(assessmentKeys.one(out.assessment_id), out);
      void client.invalidateQueries({ queryKey: assessmentKeys.list });
      navigate(`/assessments/${out.assessment_id}?tab=edit`);
    },
  });
  const slugIssue = slug && !SLUG.test(slug) ? t("حروف إنجليزية صغيرة وأرقام وشرطات فقط", "Small English letters, numbers and dashes only") : needsProblem(create.error)?.issues.find((i) => i.path === "/slug")?.message;
  const ready = Boolean(title.trim()) && SLUG.test(slug) && !create.isPending;

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("تقييم جديد", "New assessment")}
      footer={
        <>
          <Button type="submit" form="as-create" kind="primary" label={create.isPending ? t("جارٍ الإنشاء…", "Creating…") : t("إنشاء المسودة", "Create draft")} disabled={!ready} />
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
        </>
      }
    >
      <form
        id="as-create"
        className="as-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) create.mutate();
        }}
      >
        {create.error && !slugIssue ? <ErrorAlert error={create.error} /> : null}
        <div className="ma-field">
          <label className="ma-label" htmlFor="as-new-title">{t("اسم التقييم", "Assessment name")}</label>
          <input id="as-new-title" className="ma-input" dir="auto" maxLength={200} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="ma-field">
          <label className="ma-label" htmlFor="as-new-slug">{t("رابط الصفحة بالإنجليزية", "Page link, in English")}</label>
          <span className="as-slug" dir="ltr">
            <span className="b2b-muted">/assessments/</span>
            <input id="as-new-slug" className="ma-input" maxLength={60} placeholder="marketing-readiness" value={slug} aria-invalid={Boolean(slugIssue)} onChange={(e) => { setSlug(e.target.value.trim().toLowerCase()); create.reset(); }} />
          </span>
          {slugIssue ? <span className="ma-help as-issue" role="alert">{slugIssue}</span> : null}
        </div>
        <div className="ma-field">
          <label className="ma-label" htmlFor="as-new-from">{t("ابدأ من", "Start from")}</label>
          <select id="as-new-from" className="ma-input" value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">{t("تقييم فارغ", "A blank assessment")}</option>
            {rows.map((row) => <option key={row.assessment_id} value={row.assessment_id}>{t(`نسخة من «${row.title}»`, `A copy of “${row.title}”`)}</option>)}
          </select>
        </div>
        <p className="b2b-muted nf-note">{t("يبقى مسودة لا يراها الزوار حتى تنشره.", "It stays a draft visitors can't see until you publish it.")}</p>
      </form>
    </Modal>
  );
}
