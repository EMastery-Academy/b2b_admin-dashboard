import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ReactFlowProvider } from "@xyflow/react";

import { Alert, Badge, Button, Card, ErrorAlert, Field, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { StatusBadge } from "@/features/crm/ui";
import { GraphBuilder, SimTrace } from "@/features/flows/builder";
import { KIND_LABEL, summary } from "@/features/flows/model";
import { problem, useGraphEditor, useSaveGuard } from "@/features/flows/use-graph-editor";
import { JourneyInspector } from "@/features/journeys/inspector";
import { journeyBadge, journeyVersionText, runReason } from "@/features/journeys/labels";
import { JourneySwitch } from "@/features/journeys/switch";
import type { FlowGraph, SimResult } from "@/lib/api/flows";
import { journeyKeys, journeysApi, type JourneyDetail } from "@/lib/api/journeys";
import { useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";

/** `/flows/journey/:key`: one sales journey in the visual builder. */
export default function JourneyEditorPage() {
  const { key = "" } = useParams();
  const t = useT();
  const detail = useQuery({ queryKey: journeyKeys.detail(key), queryFn: () => journeysApi.get(key), staleTime: Infinity, refetchOnWindowFocus: false });
  // The canvas keeps its state when the header refreshes; it reloads only on request.
  const [epoch, setEpoch] = useState(0);
  const reload = async () => {
    await detail.refetch();
    setEpoch((e) => e + 1);
  };
  if (detail.isLoading) return <Loading />;
  if (!detail.data)
    return (
      <>
        <PageHead title={key} back={{ href: "/flows", label: t("الأتمتة", "Automations") }} />
        <ErrorAlert error={detail.error} />
      </>
    );
  return (
    <ReactFlowProvider>
      <JourneyEditor key={`${key}:${epoch}`} detail={detail.data} onReload={reload} />
    </ReactFlowProvider>
  );
}

type Dialog = null | "publish" | "reset" | "versions" | "simulate";

function JourneyEditor({ detail, onReload }: { detail: JourneyDetail; onReload: () => Promise<void> }) {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const canEdit = useCan("journeys.edit");
  const key = detail.key;
  const editor = useGraphEditor({ initialGraph: detail.draft, initialIssues: detail.issues, initialRevision: detail.draft_revision, readOnly: !canEdit });
  const { graph, issues, setIssues, revision, changed, trace, setTrace, current } = editor;
  const catalog = useQuery({ queryKey: journeyKeys.catalog, queryFn: journeysApi.catalog, staleTime: 60_000 });
  const [dialog, setDialog] = useState<Dialog>(null);
  const [conflict, setConflict] = useState(false);
  const refresh = () => client.invalidateQueries({ queryKey: journeyKeys.all });
  const errors = issues.filter((i) => i.level === "error").length;

  const onConflict = (error: unknown) => {
    if (problem(error)?.status !== 409) return;
    setDialog(null);
    setConflict(true);
  };
  const save = useMutation({
    mutationFn: () => journeysApi.saveDraft(key, graph, revision),
    onSuccess: (out) => {
      editor.saved(out);
      void refresh();
    },
    onError: onConflict,
  });
  const publish = useMutation({
    mutationFn: async (note: string) => journeysApi.publish(key, changed ? (await save.mutateAsync()).draft_revision : revision, note),
    onSuccess: async () => {
      toast.success(t("نُشرت الرحلة. تسري على من يدخلها من الآن.", "Published. It applies to customers who enter from now on."));
      setDialog(null);
      await refresh();
      await onReload();
    },
    onError: (error) => {
      onConflict(error);
      const p = problem(error);
      if (p?.status === 422 && p.errors.length) setIssues(p.errors);
    },
  });
  const reset = useMutation({
    mutationFn: () => journeysApi.reset(key, revision),
    onSuccess: async () => {
      toast.success(t("عادت الرحلة الأصلية.", "The original journey is back."));
      setDialog(null);
      await refresh();
      await onReload();
    },
    onError: onConflict,
  });

  useSaveGuard(changed, () => {
    if (changed && !save.isPending && !conflict) save.mutate();
  });

  const notConflict = (error: unknown) => (error && problem(error)?.status !== 409 ? error : null);
  const rejected = publish.error && problem(publish.error)?.status === 422;

  return (
    <>
      <PageHead
        back={{ href: "/flows", label: t("الأتمتة", "Automations") }}
        title={detail.title[lang]}
        status={<Badge def={journeyBadge(detail)} />}
        sub={
          <>
            {t("تبدأ", "Starts")}: {detail.starts[lang]} · {journeyVersionText(detail, t)}
            {detail.customized && detail.published_at ? ` · ${formatDateTime(detail.published_at)}${detail.published_by ? ` · ${detail.published_by}` : ""}` : ""}
            {detail.has_changes ? ` · ${t("في المسودة تعديلات غير منشورة", "the draft has unpublished edits")}` : ""}
          </>
        }
        actions={
          <>
            <Button icon="play" label={t("تجربة", "Test run")} onClick={() => setDialog("simulate")} />
            <Button icon="history" label={t("السجل", "History")} onClick={() => setDialog("versions")} />
            {canEdit ? (
              <>
                {detail.customized || detail.has_changes ? <Button kind="ghost" label={t("استعادة الأصلية", "Reset to original")} onClick={() => setDialog("reset")} /> : null}
                <Button kind={changed ? "primary" : "soft"} label={save.isPending ? t("جارٍ الحفظ…", "Saving…") : changed ? t("حفظ المسودة", "Save draft") : t("محفوظة", "Saved")} disabled={!changed || save.isPending || conflict} onClick={() => save.mutate()} />
                <Button kind="primary" icon="send" label={t("نشر", "Publish")} disabled={conflict || (!changed && !detail.has_changes)} onClick={() => setDialog("publish")} />
                <JourneySwitch journey={detail} />
              </>
            ) : null}
          </>
        }
      />

      {conflict ? (
        <Alert kind="warning" title={t("عدّل شخص آخر هذه الرحلة", "Someone else changed this journey")}>
          {t("لم تُحفظ تعديلاتك. حمّل آخر نسخة ثم أعد تعديلك.", "Your changes were not saved. Load the latest version and redo your edit.")}{" "}
          <Button sm label={t("تحميل الأحدث", "Load latest")} onClick={() => void onReload()} />
        </Alert>
      ) : null}
      <ErrorAlert error={notConflict(save.error) ?? catalog.error} />

      <GraphBuilder
        editor={editor}
        palette={detail.palette}
        overview={<p>{detail.stops[lang]}</p>}
        inspector={
          current ? (
            <JourneyInspector
              key={current.id}
              node={current}
              journey={detail}
              catalog={catalog.data}
              issues={issues.filter((i) => i.node === current.id)}
              readOnly={!canEdit}
              onChange={(props) => editor.updateProps(current.id, props)}
              onDelete={() => editor.removeStep(current.id)}
            />
          ) : null
        }
      />

      {trace ? (
        <Card title={t("نتيجة التجربة", "Test run result")} className="b2b-section" actions={<Button sm kind="ghost" label={t("إخفاء", "Hide")} onClick={() => setTrace(null)} />}>
          <p className="b2b-muted">{t("عميل لا يرد. لم يُرسل شيء.", "A customer who never answers. Nothing was sent.")}</p>
          <SimTrace result={trace} graph={graph} />
        </Card>
      ) : null}

      <JourneyRuns journeyKey={key} graph={detail.published} />

      {dialog === "publish" ? <PublishDialog changed={changed} errors={errors} rejected={Boolean(rejected)} error={rejected ? null : notConflict(publish.error)} pending={publish.isPending} onClose={() => setDialog(null)} onPublish={(note) => publish.mutate(note)} /> : null}
      <ConfirmModal
        open={dialog === "reset"}
        onOpenChange={(o) => !o && setDialog(null)}
        tone="warning"
        title={t("استعادة الرحلة الأصلية؟", "Reset to the original journey?")}
        message={
          <>
            {t("تعمل الأصلية فورًا لمن يدخل الرحلة، وتُحذف المسودة. الإصدارات المنشورة تبقى في السجل.", "The original runs at once for customers who enter, and the draft is discarded. Published versions stay in the history.")}
            <ErrorAlert error={notConflict(reset.error)} />
          </>
        }
        confirmLabel={t("استعادة الأصلية", "Reset to original")}
        loading={reset.isPending}
        onConfirm={() => reset.mutate()}
      />
      {dialog === "versions" ? (
        <VersionsDialog
          detail={detail}
          changed={changed}
          revision={revision}
          canEdit={canEdit}
          onClose={() => setDialog(null)}
          onRestored={async () => {
            setDialog(null);
            toast.success(t("نُسخ الإصدار إلى المسودة. انشره ليعمل.", "Copied to the draft. Publish it to make it live."));
            await refresh();
            await onReload();
          }}
        />
      ) : null}
      {dialog === "simulate" ? (
        <SimulateDialog
          detail={detail}
          graph={graph}
          onClose={() => setDialog(null)}
          onResult={(r) => {
            setTrace(r);
            setIssues(r.issues);
            setDialog(null);
          }}
        />
      ) : null}
    </>
  );
}

function PublishDialog({ changed, errors, rejected, error, pending, onClose, onPublish }: { changed: boolean; errors: number; rejected: boolean; error: unknown; pending: boolean; onClose: () => void; onPublish: (note: string) => void }) {
  const t = useT();
  const [note, setNote] = useState("");
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("نشر الرحلة", "Publish the journey")}
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
          <Button kind="primary" icon="send" label={pending ? t("جارٍ النشر…", "Publishing…") : t("نشر", "Publish")} disabled={pending} onClick={() => onPublish(note)} />
        </>
      }
    >
      <p>{t("تسري على من يدخل الرحلة من الآن. من هم فيها يكملون بالنسخة السابقة.", "It applies to customers who enter from now on. Those already in it finish on the version they started with.")}</p>
      {changed ? <Alert kind="info" title={t("تُحفظ تعديلاتك أولًا.", "Your changes are saved first.")} /> : null}
      {rejected ? (
        <Alert kind="danger" title={t("أصلح المشكلات أولًا.", "Fix the problems first.")}>{t("تجدها على الخطوات.", "They are marked on the steps.")}</Alert>
      ) : errors ? (
        <Alert kind="warning" title={t(`في آخر حفظ ${errors} مشكلة تمنع النشر.`, `The last save has ${errors} problem(s) that block publishing.`)} />
      ) : null}
      <ErrorAlert error={error} />
      <Field id="jr-note" label={t("ماذا تغيّر؟ (اختياري)", "What changed? (optional)")} value={note} maxLength={300} onChange={setNote} />
    </Modal>
  );
}

function VersionsDialog({ detail, changed, revision, canEdit, onClose, onRestored }: { detail: JourneyDetail; changed: boolean; revision: number; canEdit: boolean; onClose: () => void; onRestored: () => void }) {
  const t = useT();
  const versions = useQuery({ queryKey: journeyKeys.versions(detail.key), queryFn: () => journeysApi.versions(detail.key) });
  const restore = useMutation({ mutationFn: (v: number) => journeysApi.restore(detail.key, v, revision), onSuccess: onRestored });
  const live = detail.customized ? detail.published_version : 0;
  const rows = [...(versions.data ?? []), { version: 0, note: null, published_at: null, published_by: null }];
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={t("السجل", "History")} size="lg">
      {changed && canEdit ? <Alert kind="warning" title={t("احفظ تعديلاتك قبل الاستعادة، وإلا ضاعت.", "Save your changes before restoring, or they are lost.")} /> : null}
      <ErrorAlert error={versions.error ?? restore.error} />
      {versions.isLoading ? (
        <Loading />
      ) : (
        <table className="ma-table">
          <thead>
            <tr><th>{t("الإصدار", "Version")}</th><th>{t("نُشر", "Published")}</th><th>{t("ملاحظة", "Note")}</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.version}>
                <td>{v.version || t("الأصلية", "Original")}{v.version === live ? <> <Badge def={{ label: { ar: "تعمل الآن", en: "Live" }, tone: "success" }} /></> : null}</td>
                <td>{v.published_at ? formatDateTime(v.published_at) : "—"}{v.published_by ? ` · ${v.published_by}` : ""}</td>
                <td>{v.note ?? "—"}</td>
                <td>{canEdit ? <Button sm label={t("نسخ إلى المسودة", "Copy to draft")} disabled={changed || restore.isPending} onClick={() => restore.mutate(v.version)} /> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

function SimulateDialog({ detail, graph, onClose, onResult }: { detail: JourneyDetail; graph: FlowGraph; onClose: () => void; onResult: (r: SimResult) => void }) {
  const t = useT();
  const [hours, setHours] = useState<string>("72");
  const [moved, setMoved] = useState("no");
  const [deal, setDeal] = useState("no");
  const [level, setLevel] = useState("1");
  const run = useMutation({
    mutationFn: () => journeysApi.simulate(detail.key, { graph, meeting_in_hours: Number(hours) || 0, moved: moved === "yes", is_deal: deal === "yes", level: Number(level) }),
    onSuccess: onResult,
  });
  const yesNo: [string, string][] = [["no", t("لا", "No")], ["yes", t("نعم", "Yes")]];
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("تجربة الرحلة", "Test the journey")}
      description={t("تعرض الخطوات ومواعيدها لعميل لا يرد. لا يُرسل شيء.", "Shows the steps and their times for a customer who never answers. Nothing is sent.")}
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
          <Button kind="primary" icon="play" label={run.isPending ? t("جارٍ…", "Running…") : t("تجربة", "Run")} disabled={run.isPending} onClick={() => run.mutate()} />
        </>
      }
    >
      <ErrorAlert error={run.error} />
      {detail.key === "meeting" ? <Field id="sim-hours" type="number" label={t("الموعد بعد (ساعات)", "The meeting is in (hours)")} value={hours} min={0} max={2160} onChange={setHours} /> : null}
      {detail.checks.includes("meeting_moved") ? <Field id="sim-moved" label={t("موعد تغيّر (ليس أول حجز)", "A moved meeting (not the first booking)")} value={moved} options={yesNo} onChange={setMoved} /> : null}
      {detail.checks.includes("is_deal") ? <Field id="sim-deal" label={t("أصبح صفقة", "Already a deal")} value={deal} options={yesNo} onChange={setDeal} /> : null}
      {detail.checks.includes("no_answer_level") ? <Field id="sim-level" label={t("محاولة الاتصال", "Call attempt")} value={level} options={[["1", "1"], ["2", "2"], ["3", "3"]]} onChange={setLevel} /> : null}
    </Modal>
  );
}

function JourneyRuns({ journeyKey, graph }: { journeyKey: string; graph: FlowGraph }) {
  const t = useT();
  const lang = useLang();
  const runs = useQuery({ queryKey: journeyKeys.runs(journeyKey), queryFn: () => journeysApi.runs(journeyKey), refetchInterval: 30_000 });
  const step = (id: string | null) => {
    const node = graph.nodes.find((n) => n.id === id);
    if (!node) return id ?? "—";
    return summary(node, t) || KIND_LABEL[node.type][lang];
  };
  return (
    <Card title={t("العملاء في هذه الرحلة", "Customers in this journey")} className="b2b-section" flush>
      {runs.isLoading ? <Loading /> : <ErrorAlert error={runs.error} />}
      {runs.data && !runs.data.length ? <p className="b2b-muted" style={{ padding: "var(--space-4)" }}>{t("لم يدخلها أحد بعد.", "Nobody has entered it yet.")}</p> : null}
      {runs.data?.length ? (
        <div className="jr-scroll">
          <table className="ma-table">
            <thead>
              <tr><th>{t("العميل", "Customer")}</th><th>{t("الحالة", "Status")}</th><th>{t("آخر خطوة", "Latest step")}</th><th>{t("الخطوة التالية في", "Next step at")}</th><th>{t("سبب التوقف", "Why it stopped")}</th><th>{t("دخل في", "Entered")}</th></tr>
            </thead>
            <tbody>
              {runs.data.map((r) => (
                <tr key={r.workflow_id}>
                  <td>{r.lead_id ? <Link to={`/pipeline/${r.lead_id}`}>{r.company || r.full_name || r.lead_id}</Link> : (r.company ?? r.bitrix_deal_id ?? "—")}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td>{step(r.current_node)}</td>
                  <td>{r.next_run_at ? formatDateTime(r.next_run_at) : "—"}</td>
                  <td>{r.status === "stopped" ? runReason(r.detail, lang) : "—"}</td>
                  <td>{formatDateTime(r.started_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Card>
  );
}
