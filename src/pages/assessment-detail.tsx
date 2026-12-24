import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Alert, Badge, Button, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { AssessmentAnalyticsView } from "@/features/assessments/analytics";
import type { PreviewScreen } from "@/features/assessments/draft";
import { AssessmentEditor } from "@/features/assessments/editor";
import { FilterBar, useAssessmentFilters } from "@/features/assessments/filters";
import { PreviewFrame } from "@/features/assessments/preview-frame";
import { ResponsesPanel } from "@/features/assessments/responses";
import { STATUS } from "@/features/assessments/status";
import { TeamSettingsForm } from "@/features/assessments/team-settings";
import { Seg } from "@/features/crm/ui";
import { useAutosave, type SaveState } from "@/features/needs/autosave";
import { assessmentKeys, assessments, type Assessment, type AssessmentDraft, type TeamSettings } from "@/lib/api/assessments";
import { useCan } from "@/lib/auth/store";
import { formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";

type Tab = "analytics" | "responses" | "edit";

export default function AssessmentDetailPage() {
  const { assessmentId: id = "" } = useParams();
  const t = useT();
  const detail = useQuery({ queryKey: assessmentKeys.one(id), queryFn: () => assessments.get(id) });
  if (detail.isLoading) return <Loading />;
  if (!detail.data)
    return (
      <>
        <PageHead title={t("تقييم", "Assessment")} back={{ href: "/assessments", label: t("التقييمات", "Assessments") }} />
        <ErrorAlert error={detail.error} />
      </>
    );
  return <AssessmentDetail key={id} assessment={detail.data} />;
}

type Content = { draft: AssessmentDraft; settings: TeamSettings };

const SAVE: Record<SaveState, { ar: string; en: string }> = {
  saved: { ar: "محفوظ", en: "Saved" },
  dirty: { ar: "جارٍ الحفظ…", en: "Saving…" },
  saving: { ar: "جارٍ الحفظ…", en: "Saving…" },
  invalid: { ar: "لم يُحفظ", en: "Not saved" },
  conflict: { ar: "تعارض", en: "Conflict" },
  error: { ar: "لم يُحفظ", en: "Not saved" },
};

function AssessmentDetail({ assessment: a }: { assessment: Assessment }) {
  const t = useT();
  const id = a.assessment_id;
  const client = useQueryClient();
  const canManage = useCan("assessments.manage");
  const view = useAssessmentFilters();
  const { filters, range, patch, params } = view;
  const asked = params.get("tab");
  const tab: Tab = asked === "responses" || asked === "edit" ? asked : "analytics";
  const [screen, setScreen] = useState<PreviewScreen & { seq: number }>({ seq: 1, name: "intro" });

  /** Keeps the page's copy in step with what was just saved. */
  const adopt = async (request: Promise<Assessment>) => {
    const out = await request;
    await client.cancelQueries({ queryKey: assessmentKeys.one(id) });
    client.setQueryData(assessmentKeys.one(id), out);
    void client.invalidateQueries({ queryKey: assessmentKeys.list });
    return out;
  };
  // Held here, not in the tab: leaving the tab must not drop an edit waiting to be saved.
  const auto = useAutosave<Content>({
    initial: { draft: a.draft, settings: a.settings },
    revision: a.revision,
    canEdit: canManage,
    save: async (content, base_revision) => (await adopt(assessments.update(id, { base_revision, ...content }))).revision,
  });
  const { draft, settings } = auto.value;
  const loadTheirs = async () => {
    const latest = await adopt(assessments.get(id));
    auto.adopt({ draft: latest.draft, settings: latest.settings }, latest.revision);
  };
  // Changed elsewhere while nothing here is waiting: take it.
  const behind = auto.state === "saved" && a.revision > auto.revision();
  useEffect(() => {
    if (behind) auto.adopt({ draft: a.draft, settings: a.settings }, a.revision);
  });

  const analytics = useQuery({
    queryKey: assessmentKeys.analytics(id, filters),
    queryFn: () => assessments.analytics(id, filters),
    enabled: tab === "analytics",
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  // Unfiltered: a filter must not remove its own alternatives from the menus.
  const period = { from: range.from, to: range.to };
  const choices = useQuery({
    queryKey: assessmentKeys.analytics(id, period),
    queryFn: () => assessments.analytics(id, period),
    placeholderData: keepPreviousData,
    enabled: tab !== "edit",
  });

  return (
    <>
      <PageHead
        title={a.title}
        back={{ href: "/assessments", label: t("التقييمات", "Assessments") }}
        status={<Badge def={STATUS[a.status]} />}
        actions={<StatusActions assessment={a} saved={auto.state === "saved"} />}
      />
      {a.status === "published" && a.unpublished_changes ? (
        <Alert kind="info" title={t("توجد تعديلات لم تُنشر بعد", "There are changes that are not published yet")}>
          {t("الموقع يعرض آخر نسخة منشورة.", "The site shows the last published version.")}
        </Alert>
      ) : null}
      <div className="as-tabs">
        <Seg
          label={t("أقسام التقييم", "Assessment sections")}
          value={tab}
          onChange={(next) => patch({ tab: next })}
          options={[
            { value: "analytics", label: t("التحليلات", "Analytics") },
            { value: "responses", label: t("الأشخاص والإجابات", "People & answers") },
            { value: "edit", label: canManage ? t("تعديل المحتوى", "Edit content") : t("المحتوى", "Content") },
          ]}
        />
        {canManage && (tab === "edit" || auto.state !== "saved") ? (
          <span className="es-save" role="status" data-state={auto.state}>{t(SAVE[auto.state].ar, SAVE[auto.state].en)}</span>
        ) : null}
      </div>
      {auto.conflict ? (
        <Alert kind="warning" title={t("عدّل شخص آخر هذا التقييم", "Someone else changed this assessment")}>
          <span className="ne-actions">
            <Button kind="soft" sm icon="refresh" label={t("تحميل الأحدث", "Load theirs")} onClick={() => void loadTheirs()} />
            <Button kind="ghost" sm label={t("احتفظ بتعديلاتي", "Keep mine")} onClick={auto.keepMine} />
          </span>
        </Alert>
      ) : null}
      {auto.state === "error" || auto.state === "invalid" ? (
        <Alert kind="danger" title={t("لم تُحفظ آخر التعديلات", "The last changes are not saved")}>
          <span className="ne-actions">
            {auto.state === "error" ? auto.failure : auto.issues[0]?.message}
            <Button kind="soft" sm icon="refresh" label={t("إعادة المحاولة", "Try again")} onClick={auto.saveNow} />
          </span>
        </Alert>
      ) : null}
      {tab === "edit" ? (
        <div className="es-layout">
          <AssessmentEditor
            draft={draft}
            edit={(next) => auto.setValue({ draft: next, settings })}
            issues={a.issues}
            readOnly={!canManage}
            pending={auto.state !== "saved"}
            onShow={(next) => setScreen(({ seq }) => ({ ...next, seq: seq + 1 }))}
            team={
              <TeamSettingsForm
                assessment={a}
                settings={settings}
                onSettings={(next) => auto.setValue({ draft, settings: next })}
                readOnly={!canManage}
                saved={auto.state === "saved"}
                saveSlug={async (slug) => auto.bumpRevision((await adopt(assessments.update(id, { base_revision: auto.revision(), slug }))).revision)}
              />
            }
          />
          <PreviewFrame siteUrl={a.url} draft={draft} screen={screen} />
        </div>
      ) : (
        <FilterBar {...view} choices={choices.data} />
      )}
      {tab === "edit" ? null : tab === "analytics" ? (
        <>
          {analytics.isLoading ? <Loading /> : <ErrorAlert error={analytics.error} />}
          {analytics.data ? (
            <AssessmentAnalyticsView
              data={analytics.data}
              onAnswer={(question, option) => patch({ tab: "responses", question, option })}
              onLevel={(level) => patch({ tab: "responses", level })}
            />
          ) : null}
        </>
      ) : (
        <ResponsesPanel key={JSON.stringify(filters)} id={id} filters={filters} open={params.get("response")} onOpen={(response) => patch({ response: response ?? undefined })} />
      )}
    </>
  );
}

type Action = "publish" | "draft" | "archived";

function StatusActions({ assessment: a, saved }: { assessment: Assessment; /** False while an edit is on its way: publishing would leave it out. */ saved: boolean }) {
  const t = useT();
  const client = useQueryClient();
  const canManage = useCan("assessments.manage");
  const [asking, setAsking] = useState<Action | null>(null);
  const run = useMutation({
    mutationFn: (action: Action) => (action === "publish" ? assessments.publish(a.assessment_id, a.revision) : assessments.setStatus(a.assessment_id, action)),
    onSuccess: (out, action) => {
      client.setQueryData(assessmentKeys.one(a.assessment_id), out);
      void client.invalidateQueries({ queryKey: assessmentKeys.list });
      setAsking(null);
      if (action === "publish") toast.success(t("نُشر التقييم", "Published"), t("يظهر على الموقع خلال دقيقة.", "It is on the site within a minute."));
      else toast.success(t("لم يعد التقييم متاحًا على الموقع", "Taken off the site"));
    },
    // Edited or published elsewhere meanwhile: show the current state behind the message.
    onError: () => void client.invalidateQueries({ queryKey: assessmentKeys.one(a.assessment_id) }),
  });
  const live = a.status === "published";
  const ask = (action: Action) => {
    run.reset();
    setAsking(action);
  };
  const text = {
    publish: {
      title: t("نشر التقييم؟", "Publish this assessment?"),
      message: t("سيراه كل زوار الموقع، وكل من ينهيه يصل إلى فريق المبيعات و Bitrix.", "Every site visitor will see it, and everyone who finishes reaches the sales team and Bitrix."),
      confirm: t("نشر", "Publish"),
    },
    draft: {
      title: t("إيقاف التقييم؟", "Take it off the site?"),
      message: t("لن يبدأه أحد بعد الآن. النتائج السابقة وروابطها تبقى تعمل، ويمكنك نشره من جديد.", "Nobody can start it any more. Earlier results and their links keep working, and you can publish it again."),
      confirm: t("إيقاف", "Take off"),
    },
    archived: {
      title: t("أرشفة التقييم؟", "Archive this assessment?"),
      message: t("يُزال من الموقع ويبقى هنا مع كل إجاباته. يمكنك نشره من جديد لاحقًا.", "It leaves the site and stays here with all its answers. You can publish it again later."),
      confirm: t("أرشفة", "Archive"),
    },
  }[asking ?? "publish"];

  return (
    <>
      {live ? <Button kind="ghost" sm icon="link" label={t("فتح الصفحة", "Open page")} href={a.url} target="_blank" rel="noreferrer" /> : null}
      {canManage ? (
        <>
          {a.status !== "archived" ? <Button kind="ghost" sm icon="folder" label={t("أرشفة", "Archive")} onClick={() => ask("archived")} /> : null}
          {live ? <Button kind="soft" sm icon="eyeOff" label={t("إيقاف", "Take off site")} onClick={() => ask("draft")} /> : null}
          {!live || a.unpublished_changes ? (
            <Button
              kind="primary"
              sm
              icon="send"
              label={live ? t("نشر التعديلات", "Publish changes") : t("نشر", "Publish")}
              disabled={a.issues.length > 0 || !saved}
              title={a.issues.length ? t(`ينقصه ${formatNumber(a.issues.length)} قبل النشر: ${a.issues[0].message}`, `${a.issues.length} to fix first: ${a.issues[0].message}`) : undefined}
              onClick={() => ask("publish")}
            />
          ) : null}
        </>
      ) : null}
      <ConfirmModal
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        tone={asking === "publish" ? "primary" : "warning"}
        title={text.title}
        message={text.message}
        description={run.error ? t("تعذّر التنفيذ. حُدّثت الصفحة، راجعها ثم أعد المحاولة.", "It did not work. The page was refreshed: check it and try again.") : undefined}
        confirmLabel={text.confirm}
        loading={run.isPending}
        onConfirm={() => asking && run.mutate(asking)}
      />
    </>
  );
}
