import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { AppLink } from "@/components/ui/app-link";
import { DataTable } from "@/components/ui/data-table";
import { Badge, Button, Card, PageHead } from "@/components/ui/kit";
import { CreateAssessmentModal } from "@/features/assessments/create-modal";
import { STATUS } from "@/features/assessments/status";
import { assessmentKeys, assessments, type AssessmentRow } from "@/lib/api/assessments";
import { useCan } from "@/lib/auth/store";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { useT } from "@/lib/i18n";

export default function AssessmentsPage() {
  const t = useT();
  const list = useQuery({ queryKey: assessmentKeys.list, queryFn: assessments.list });
  const canManage = useCan("assessments.manage");
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHead
        title={t("التقييمات", "Assessments")}
        sub={t("التقييمات على موقع أكاديمية المبيعات ونتائجها", "The Sales Academy site's assessments and their results")}
        actions={canManage ? <Button kind="primary" sm icon="plus" label={t("تقييم جديد", "New assessment")} onClick={() => setCreating(true)} /> : null}
      />
      {creating ? <CreateAssessmentModal rows={list.data ?? []} onClose={() => setCreating(false)} /> : null}
      <Card flush>
        <DataTable<AssessmentRow>
          rows={list.data ?? []}
          loading={list.isLoading}
          error={list.error}
          empty={t("لا توجد تقييمات بعد.", "No assessments yet.")}
          exportConfig={false}
          showColumnToggle={false}
          columns={[
            {
              key: "title",
              header: t("التقييم", "Assessment"),
              cell: (r) => (
                <span className="as-title-cell">
                  <AppLink to={`/assessments/${r.assessment_id}`}><strong>{r.title}</strong></AppLink>
                  <span className="b2b-muted b2b-mono" dir="ltr">/assessments/{r.slug}</span>
                </span>
              ),
            },
            { key: "status", header: t("الحالة", "Status"), cell: (r) => <Badge def={STATUS[r.status]} /> },
            { key: "started", header: t("بدأوا", "Started"), cell: (r) => <span className="ma-num">{formatNumber(r.started)}</span>, sortable: true },
            { key: "completed", header: t("أنهوا", "Finished"), cell: (r) => <span className="ma-num">{formatNumber(r.completed)}</span>, sortable: true },
            { key: "completion_rate", header: t("نسبة الإكمال", "Completion"), cell: (r) => <span className="ma-num">{r.completion_rate === null ? "—" : formatPercent(r.completion_rate)}</span> },
            { key: "avg_score", header: t("متوسط الدرجة", "Average score"), cell: (r) => <span className="ma-num">{r.avg_score === null ? "—" : formatNumber(r.avg_score)}</span> },
            { key: "published_at", header: t("آخر نشر", "Last published"), cell: (r) => formatDate(r.published_at) },
          ]}
        />
      </Card>
    </>
  );
}
