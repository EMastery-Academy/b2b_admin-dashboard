import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";

import { DataTable } from "@/components/ui/data-table";
import { Badge, Button, Card, Dl, ErrorAlert, Loading, type BadgeDef } from "@/components/ui/kit";
import { Modal } from "@/components/ui/modal";
import { SearchBox } from "@/components/ui/paged-list";
import { Pagination } from "@/components/ui/primitives";
import { SelectField } from "@/components/ui/select";
import { StatusBadge, TagChips } from "@/features/crm/ui";
import { assessmentKeys, assessments, type AssessmentFilters, type AssessmentPerson } from "@/lib/api/assessments";
import { ApiError } from "@/lib/api/client";
import { crm, crmKeys } from "@/lib/api/crm";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { sourceName } from "./filters";

const LIMIT = 25;
const DONE: BadgeDef = { label: { ar: "أنهى", en: "Finished" }, tone: "success" };
const OPEN: BadgeDef = { label: { ar: "لم يكمل", en: "Not finished" }, tone: "neutral" };

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Props = {
  id: string;
  filters: AssessmentFilters;
  /** The open person, kept in the URL. */
  open: string | null;
  onOpen: (responseId: string | null) => void;
};

/** Mount with a `key` of the filters: a new filter starts at the first page. */
export function ResponsesPanel({ id, filters, open, onOpen }: Props) {
  const t = useT();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  // The charts count answers of people who finished: open on the same people.
  const [status, setStatus] = useState(filters.question ? "completed" : "all");
  const [offset, setOffset] = useState(0);
  const query = { ...filters, search: search || undefined, status: status === "all" ? undefined : status };

  const list = useQuery({
    queryKey: assessmentKeys.responses(id, { ...query, offset }),
    queryFn: () => assessments.responses(id, { ...query, limit: LIMIT, offset }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const file = useMutation({ mutationFn: () => assessments.export(id, query), onSuccess: ({ blob, filename }) => save(blob, filename) });

  return (
    <>
      <ErrorAlert error={file.error} />
      <Card flush>
        <DataTable<AssessmentPerson>
          rows={list.data?.items ?? []}
          loading={list.isLoading}
          error={list.error}
          empty={t("لا يوجد أشخاص بهذه الفلاتر.", "Nobody matches these filters.")}
          exportConfig={false}
          toolbar={
            <>
              <SearchBox
                placeholder={t("ابحث بالاسم أو الشركة أو البريد أو الجوال", "Search name, company, email or phone")}
                value={text}
                onChange={setText}
                onSubmit={(value) => {
                  setSearch(value.trim());
                  setOffset(0);
                }}
              />
              <SelectField
                label={t("الحالة", "Status")}
                value={status}
                onChange={(value) => {
                  setStatus(value);
                  setOffset(0);
                }}
                options={[
                  { value: "all", label: t("كل الحالات", "All statuses") },
                  { value: "completed", label: t("أنهوا", "Finished") },
                  { value: "started", label: t("لم يكملوا", "Not finished") },
                ]}
              />
              <Button kind="ghost" sm icon="download" label={file.isPending ? t("جارٍ التجهيز…", "Preparing…") : t("تحميل Excel", "Download Excel")} disabled={file.isPending} onClick={() => file.mutate()} />
            </>
          }
          columns={[
            {
              key: "full_name",
              header: t("الشخص", "Person"),
              cell: (r) => (
                <button type="button" className="as-person" onClick={() => onOpen(r.response_id)}>
                  <strong>{r.full_name ?? t("بدون بيانات", "No details")}</strong>
                  <span className="b2b-muted">{[r.job_title, r.company].filter(Boolean).join(" · ") || t("لم يصل إلى نموذج البيانات", "Did not reach the details form")}</span>
                </button>
              ),
            },
            { key: "score", header: t("الدرجة", "Score"), cell: (r) => (r.score === null ? "—" : <strong className="ma-num">{formatNumber(r.score)}</strong>) },
            { key: "level", header: t("المستوى", "Level"), cell: (r) => r.level ?? "—" },
            { key: "team_size", header: t("حجم الفريق", "Team size"), cell: (r) => <bdi>{r.team_size ?? "—"}</bdi> },
            {
              key: "status",
              header: t("الحالة", "Status"),
              cell: (r) =>
                r.status === "completed" ? <Badge def={DONE} /> : (
                  <span className="as-open"><Badge def={OPEN} /> <span className="b2b-muted ma-num" dir="ltr">{formatNumber(r.answered)}/{formatNumber(r.questions)}</span></span>
                ),
            },
            { key: "utm_source", header: t("المصدر", "Source"), cell: (r) => sourceName(r.utm_source, t) },
            { key: "started_at", header: t("التاريخ", "Date"), cell: (r) => formatDateTime(r.completed_at ?? r.started_at) },
          ]}
          footer={list.data ? <Pagination total={list.data.total} limit={LIMIT} offset={offset} onPage={setOffset} /> : null}
        />
      </Card>
      <PersonModal id={id} responseId={open} onClose={() => onOpen(null)} />
    </>
  );
}

function PersonModal({ id, responseId, onClose }: { id: string; responseId: string | null; onClose: () => void }) {
  const t = useT();
  const query = useQuery({
    queryKey: assessmentKeys.response(id, responseId ?? ""),
    queryFn: () => assessments.response(id, responseId ?? ""),
    enabled: Boolean(responseId),
  });
  const r = query.data;
  const priorities = r?.result?.axes.filter((axis) => r.result?.priorities.includes(axis.id)).map((axis) => axis.label) ?? [];
  return (
    <Modal open={Boolean(responseId)} onOpenChange={(next) => !next && onClose()} size="lg" title={r ? (r.full_name ?? t("شخص لم يكمل التقييم", "Someone who did not finish")) : t("الإجابات", "Answers")}>
      {query.isLoading ? <Loading /> : <ErrorAlert error={query.error} />}
      {r ? (
        <div className="as-stack">
          {r.result ? (
            <div className="as-result">
              <p className="as-result__score">
                <strong>{formatNumber(r.result.score)}</strong> <span className="b2b-muted">{t("من 100", "out of 100")} · {r.result.level.name}</span>
              </p>
              <ul className="as-shares">
                {r.result.axes.map((axis) => (
                  <li key={axis.id}>
                    <div className="as-share">
                      <span className="as-share__label"><bdi>{axis.label}</bdi></span>
                      <span className="as-share__value"><span className="ma-num">{formatNumber(axis.percent)}%</span> <span className="b2b-muted">{axis.band_label}</span></span>
                      <span className="as-share__track" aria-hidden><span style={{ width: `${axis.percent}%` }} /></span>
                    </div>
                  </li>
                ))}
              </ul>
              {priorities.length ? <p className="b2b-muted">{t("الأولويات", "Priorities")}: {priorities.join("، ")}</p> : null}
            </div>
          ) : null}
          <Dl
            rows={[
              [t("الشركة", "Company"), r.company ?? "—"],
              [t("المسمى الوظيفي", "Job title"), r.job_title ?? "—"],
              [t("حجم فريق المبيعات", "Sales team size"), <bdi key="size">{r.team_size ?? "—"}</bdi>],
              [t("الجوال", "Phone"), r.phone ? <a href={`tel:${r.phone}`} dir="ltr">{r.phone}</a> : "—"],
              [t("البريد", "Email"), r.email ? <a href={`mailto:${r.email}`} dir="ltr">{r.email}</a> : "—"],
              [t("المصدر", "Source"), [sourceName(r.utm_source, t), r.utm_medium, r.utm_campaign].filter(Boolean).join(" / ")],
              [t("بدأ", "Started"), formatDateTime(r.started_at)],
              [t("أنهى", "Finished"), r.completed_at ? formatDateTime(r.completed_at) : t(`أجاب عن ${r.answered} من ${r.questions}`, `Answered ${r.answered} of ${r.questions}`)],
              ...(r.status === "completed"
                ? ([
                    [t("بريد النتيجة للعميل", "Result email"), <StatusBadge key="email" status={r.email_status} />],
                    [t("إشعار الفريق", "Team email"), <StatusBadge key="team" status={r.team_status} />],
                    [t("رقم العميل في Bitrix", "Bitrix lead"), <span key="lead" className="ma-num">{r.bitrix_lead_id ?? "—"}</span>],
                    [t("وسوم ActiveCampaign", "ActiveCampaign tags"), r.email ? <ContactTags key="ac" email={r.email} /> : "—"],
                    [t("صفحة النتيجة", "Result page"), r.result_url ? <a key="url" href={r.result_url} target="_blank" rel="noreferrer">{t("افتحها كما يراها العميل", "Open as the customer sees it")}</a> : "—"],
                  ] as [React.ReactNode, React.ReactNode][])
                : []),
            ]}
          />
          <section className="ne-answers" aria-label={t("الإجابات", "Answers")}>
            <dl>
              {r.answers.map((a) => (
                <div key={a.question_id}>
                  <dt><bdi>{`${a.number}. ${a.question}`}</bdi></dt>
                  <dd>
                    {a.answer ? <bdi>{a.answer}</bdi> : <span className="b2b-muted">{t("بلا إجابة", "Not answered")}</span>}
                    {a.points !== null ? <small>{t(`النقاط: ${a.points}`, `Points: ${a.points}`)}</small> : null}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      ) : null}
    </Modal>
  );
}

/** The contact's tags as ActiveCampaign has them now. */
function ContactTags({ email }: { email: string }) {
  const t = useT();
  const query = useQuery({ queryKey: crmKeys.acContact(email), queryFn: () => crm.acContact(email), retry: false });
  if (query.isLoading) return <span className="b2b-muted">{t("جارٍ التحميل…", "Loading…")}</span>;
  if (query.data) return <TagChips tags={query.data.tags} />;
  const missing = query.error instanceof ApiError && query.error.status === 404;
  return <span className="b2b-muted">{missing ? t("ليس في ActiveCampaign بعد", "Not in ActiveCampaign yet") : t("تعذّر جلب الوسوم", "Couldn't load the tags")}</span>;
}
