import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAutomationSwitches } from "@/features/flows/automation-switches";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { Alert, Badge, Button, Card, ErrorAlert, Field, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { crm } from "@/lib/api/crm";
import {
  flowKeys,
  flowsApi,
  type FlowDetail,
  type FlowGraph,
  type Issue,
  type NodeKind,
  type SimEvent,
  type SimResult,
} from "@/lib/api/flows";
import { useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { StatusBadge } from "@/features/crm/ui";
import { Inspector } from "@/features/flows/inspector";
import {
  GROUP_COLOR,
  HANDLES,
  HANDLE_LABEL,
  KIND_GROUP,
  KIND_LABEL,
  ON_LABEL,
  PALETTE,
  SHORT,
  STATUS_BADGE,
  defaults,
  edgeOf,
  fromFlow,
  issueText,
  newId,
  toFlow,
  type StepData,
} from "@/features/flows/model";
import { NODE_TYPES } from "@/features/flows/node-types";

function problem(error: unknown): { status: number; errors: Issue[]; current?: number; message: string } | null {
  if (!(error instanceof ApiError)) return null;
  const d = error.details.detail as { errors?: Issue[]; current_revision?: number; message?: string } | string | undefined;
  if (typeof d === "object" && d) return { status: error.status, errors: d.errors ?? [], current: d.current_revision, message: d.message ?? error.message };
  return { status: error.status, errors: [], message: typeof d === "string" ? d : error.message };
}

/** `/flows/:flowId` (custom flow) and `/flows/builtin/:key` (a built-in automation, read-only). */
export default function FlowEditorPage() {
  const { flowId = "", key = "" } = useParams();
  const t = useT();
  const builtin = useQuery({ queryKey: flowKeys.builtin, queryFn: flowsApi.builtin, enabled: Boolean(key), staleTime: 5 * 60_000 });
  const detail = useQuery({ queryKey: flowKeys.detail(flowId), queryFn: () => flowsApi.get(flowId), enabled: Boolean(flowId), staleTime: Infinity, refetchOnWindowFocus: false });
  // The canvas keeps its state across header refreshes (publish, pause); it reloads only on request.
  const [epoch, setEpoch] = useState(0);
  const reload = async () => {
    await detail.refetch();
    setEpoch((e) => e + 1);
  };
  const back = { href: "/flows", label: t("الأتمتة", "Automations") };

  if (key) {
    if (builtin.isLoading) return <Loading />;
    const item = builtin.data?.find((b) => b.key === key);
    if (!item)
      return (
        <>
          <PageHead title={key} back={back} />
          <ErrorAlert error={builtin.error ?? new Error(t("أتمتة غير معروفة", "Unknown automation"))} />
        </>
      );
    return (
      <ReactFlowProvider>
        <Editor builtin={{ key: item.key, title: item.title, graph: item.graph }} />
      </ReactFlowProvider>
    );
  }
  if (detail.isLoading) return <Loading />;
  if (!detail.data)
    return (
      <>
        <PageHead title={flowId} back={back} />
        <ErrorAlert error={detail.error} />
      </>
    );
  return (
    <ReactFlowProvider>
      <Editor key={`${flowId}:${epoch}`} detail={detail.data} onReload={reload} />
    </ReactFlowProvider>
  );
}

type Dialog = null | "publish" | "pause" | "resume" | "archive" | "versions" | "simulate" | "settings" | "clone";

function Editor({ detail, builtin, onReload }: { detail?: FlowDetail; builtin?: { key: string; title: string; graph: FlowGraph }; onReload?: () => Promise<void> }) {
  const t = useT();
  const navigate = useNavigate();
  const client = useQueryClient();
  const canEdit = useCan("flows.edit");
  const canPublish = useCan("flows.publish");
  const readOnly = Boolean(builtin) || !canEdit || detail?.status === "archived";
  const flowId = detail?.flow_id ?? "";
  const initialGraph = detail?.draft ?? builtin!.graph;

  const catalog = useQuery({ queryKey: flowKeys.catalog, queryFn: flowsApi.catalog, staleTime: 5 * 60_000 });
  // An edited copy of a built-in automation: the built-in keeps running until it is switched off.
  const switches = useAutomationSwitches();
  const builtins = useQuery({ queryKey: flowKeys.builtin, queryFn: flowsApi.builtin, staleTime: 5 * 60_000, enabled: Boolean(detail?.source_builtin) });
  const replaces = detail?.source_builtin ?? null;
  const builtinStillOn = Boolean(replaces && switches.allowed(replaces));
  const turnBuiltinOff = async () => {
    if (!replaces) return;
    await switches.setAutomation(replaces, false, (builtins.data ?? []).map((b) => b.key));
    toast.success(t(`أُوقفت الأتمتة المدمجة ${replaces}.`, `Built-in ${replaces} is off.`));
  };
  const initial = useMemo(() => toFlow(initialGraph, detail?.issues ?? [], readOnly), [initialGraph, detail?.issues, readOnly]);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<StepData>>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges);
  const [issues, setIssues] = useState<Issue[]>(detail?.issues ?? []);
  const [revision, setRevision] = useState(detail?.draft_revision ?? 0);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(initialGraph));
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [conflict, setConflict] = useState<number | null>(null);
  const [trace, setTrace] = useState<SimResult | null>(null);
  const [meta, setMeta] = useState({ name: detail?.name ?? builtin?.title ?? "", description: detail?.description ?? "", daily_cap: detail?.daily_cap ?? 500 });
  const [metaDirty, setMetaDirty] = useState(false);

  const graph = useMemo(() => fromFlow(nodes, edges), [nodes, edges]);
  const graphJson = useMemo(() => JSON.stringify(graph), [graph]);
  const dirty = !readOnly && (graphJson !== savedJson || metaDirty);
  const errors = issues.filter((i) => i.level === "error");

  // Trace + issues are decorations: they ride on the node data handed to the canvas.
  const traceAt = useMemo(() => {
    const map = new Map<string, { at: number }>();
    for (const s of trace?.steps ?? []) if (!map.has(s.node)) map.set(s.node, { at: s.at_hours });
    return map;
  }, [trace]);
  const shown = useMemo(
    () => nodes.map((n) => ({ ...n, data: { ...n.data, issues: issues.filter((i) => i.node === n.id), readOnly, trace: traceAt.get(n.id) ?? null } })),
    [nodes, issues, readOnly, traceAt],
  );
  const shownEdges = useMemo(
    () =>
      edges.map((e) => {
        const handle = e.sourceHandle ?? "next";
        const label = HANDLE_LABEL[handle];
        return { ...e, ...edgeOf({ id: e.id, source: e.source, target: e.target, handle }, issues), label: handle === "next" || !label ? undefined : t(label.ar, label.en) };
      }),
    [edges, issues, t],
  );

  // ---------------------------------------------------------------- save / publish
  const save = useMutation({
    mutationFn: () =>
      flowsApi.saveDraft(flowId, {
        graph,
        base_revision: revision,
        ...(metaDirty ? { name: meta.name.trim() || detail!.name, description: meta.description || null, daily_cap: meta.daily_cap } : {}),
      }),
    onSuccess: (out, _v, _c) => {
      setRevision(out.draft_revision);
      setIssues(out.issues);
      setSavedJson(graphJson);
      setMetaDirty(false);
      void client.invalidateQueries({ queryKey: ["flows", "list"] });
    },
    onError: (error) => {
      const p = problem(error);
      if (p?.status === 409) setConflict(p.current ?? null);
    },
  });
  const publish = useMutation({
    mutationFn: async ({ note, offBuiltin }: { note: string; offBuiltin: boolean }) => {
      let base = revision;
      if (dirty) base = (await save.mutateAsync()).draft_revision;
      const out = await flowsApi.publish(flowId, base, note);
      if (offBuiltin) await turnBuiltinOff();
      return out;
    },
    onSuccess: (out) => {
      toast.success(t(`نُشر الإصدار ${out.published_version}. التشغيلات الجديدة تستخدمه.`, `Version ${out.published_version} is live for new runs.`));
      setDialog(null);
      void client.invalidateQueries({ queryKey: flowKeys.detail(flowId) });
      void client.invalidateQueries({ queryKey: ["flows", "list"] });
    },
    onError: (error) => {
      const p = problem(error);
      if (p?.status === 422 && p.errors.length) setIssues(p.errors);
    },
  });
  const status = useMutation({
    mutationFn: (next: "published" | "paused" | "archived") => flowsApi.setStatus(flowId, next),
    onSuccess: (out) => {
      toast.success(out.status === "paused" ? t("أُوقف التدفق. التشغيلات تتوقف عند خطوتها التالية.", "Flow paused. Runs stop at their next step.") : out.status === "archived" ? t("أُرشف التدفق.", "Flow archived.") : t("استؤنف التدفق.", "Flow resumed."));
      setDialog(null);
      void client.invalidateQueries({ queryKey: flowKeys.detail(flowId) });
      void client.invalidateQueries({ queryKey: ["flows", "list"] });
    },
  });
  const clone = useMutation({
    mutationFn: (name: string) => flowsApi.create({ name, from_builtin: builtin?.key }),
    onSuccess: (out) => navigate(`/flows/${out.flow_id}`),
  });

  // Cmd/Ctrl+S saves.
  const saveRef = useRef(() => {});
  useEffect(() => {
    saveRef.current = () => {
      if (dirty && !save.isPending && conflict === null) save.mutate();
    };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---------------------------------------------------------------- graph edits
  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || c.source === c.target) return;
      const target = nodes.find((n) => n.id === c.target);
      if (!target || target.data.node.type === "trigger") return;
      const handle = c.sourceHandle ?? "next";
      setEdges((eds) => addEdge({ ...edgeOf({ id: `e-${c.source}-${handle}-${c.target}`, source: c.source, target: c.target, handle }) }, eds.filter((e) => !(e.source === c.source && (e.sourceHandle ?? "next") === handle))));
    },
    [nodes, setEdges],
  );

  function addStep(kind: NodeKind) {
    const from = nodes.find((n) => n.id === selected) ?? nodes[nodes.length - 1];
    const id = newId(SHORT[kind], nodes.map((n) => n.id));
    const exits = from ? HANDLES[from.data.node.type] : [];
    const free = from ? exits.find((h) => !edges.some((e) => e.source === from.id && (e.sourceHandle ?? "next") === h)) : undefined;
    // A branch's steps go under their own exit: left for the first, right for the second.
    const shift = free && exits.length > 1 ? (exits.indexOf(free) - (exits.length - 1) / 2) * 280 : 0;
    const node = { id, type: kind, props: defaults(kind), position: { x: (from ? from.position.x : 0) + shift, y: (from ? from.position.y : 0) + 150 } };
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), { ...toFlow({ schema_version: 1, nodes: [node], edges: [] }, [], false).nodes[0], selected: true }]);
    if (from && free) setEdges((eds) => [...eds, edgeOf({ id: `e-${from.id}-${free}-${id}`, source: from.id, target: id, handle: free })]);
    setSelected(id);
  }

  function updateProps(id: string, props: Record<string, unknown>) {
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, node: { ...n.data.node, props } } } : n)));
  }

  function removeStep(id: string) {
    setNodes((ns) => ns.filter((n) => n.id !== id));
    setEdges((eds) => eds.filter((e) => e.source !== id && e.target !== id));
    setSelected(null);
  }

  const current = nodes.find((n) => n.id === selected);
  const statusDef = detail ? STATUS_BADGE[detail.status] : { label: { ar: "مدمجة", en: "Built-in" }, tone: "info" as const };
  const saveLabel = save.isPending ? t("جارٍ الحفظ…", "Saving…") : dirty ? t("حفظ", "Save") : t("محفوظ", "Saved");

  return (
    <>
      <PageHead
        back={{ href: "/flows", label: t("الأتمتة", "Automations") }}
        title={meta.name}
        status={<Badge def={statusDef} />}
        sub={
          detail ? (
            <>
              {detail.published_version ? t(`الإصدار المنشور ${detail.published_version}`, `Live version ${detail.published_version}`) : t("لم يُنشر بعد", "Not published yet")}
              {detail.has_changes ? ` · ${t("في المسودة تغييرات غير منشورة", "draft has unpublished changes")}` : ""}
              {detail.updated_at ? ` · ${t("آخر تعديل", "edited")} ${formatDateTime(detail.updated_at)}${detail.updated_by ? ` · ${detail.updated_by}` : ""}` : ""}
            </>
          ) : (
            t("أتمتة مدمجة في الكود (للعرض). انسخها لتعديلها كتدفق مخصص.", "Built into the code (view only). Clone it to edit as a custom flow.")
          )
        }
        actions={
          builtin ? (
            canEdit ? <Button kind="primary" icon="edit" label={t("تعديل الخطوات (نسخة قابلة للتعديل)", "Edit steps (editable copy)")} onClick={() => setDialog("clone")} /> : null
          ) : (
            <>
              <Button icon="play" label={t("محاكاة", "Simulate")} onClick={() => setDialog("simulate")} />
              <Button icon="history" label={t("الإصدارات", "Versions")} onClick={() => setDialog("versions")} />
              {!readOnly ? <Button icon="settings" label={t("الإعدادات", "Settings")} onClick={() => setDialog("settings")} /> : null}
              {!readOnly ? <Button kind={dirty ? "primary" : "soft"} label={saveLabel} disabled={!dirty || save.isPending || conflict !== null} onClick={() => save.mutate()} /> : null}
              {canPublish && !readOnly ? <Button kind="primary" icon="send" label={t("نشر", "Publish")} disabled={conflict !== null} onClick={() => setDialog("publish")} /> : null}
              {canPublish && detail?.status === "published" ? <Button label={t("إيقاف", "Pause")} onClick={() => setDialog("pause")} /> : null}
              {canPublish && detail?.status === "paused" ? <Button label={t("استئناف", "Resume")} onClick={() => setDialog("resume")} /> : null}
              {canPublish && detail && detail.status !== "archived" ? <Button kind="ghost" label={t("أرشفة", "Archive")} onClick={() => setDialog("archive")} /> : null}
            </>
          )
        }
      />

      {conflict !== null ? (
        <Alert kind="warning" title={t("عدّل شخص آخر هذا التدفق", "Someone else changed this flow")}>
          {t("لم تُحفظ تغييراتك. حمّل آخر نسخة ثم أعد تعديلك.", "Your changes were not saved. Load the latest version and redo your edit.")}{" "}
          <Button sm label={t("تحميل الأحدث", "Load latest")} onClick={() => void onReload?.()} />
        </Alert>
      ) : null}
      <ErrorAlert error={save.error && problem(save.error)?.status !== 409 ? save.error : status.error ?? clone.error} />
      {replaces && builtinStillOn && detail?.status === "published" ? (
        <Alert kind="warning" title={t(`الأتمتة المدمجة ${replaces} ما زالت تعمل بجانب هذا التدفق`, `The built-in ${replaces} still runs next to this flow`)}>
          {t("قد يتلقى العملاء الرسائل من الاثنين.", "Contacts may get messages from both.")}{" "}
          {switches.editable ? <Button sm label={t("أوقف المدمجة", "Turn the built-in off")} disabled={switches.pending} onClick={() => void turnBuiltinOff()} /> : null}
        </Alert>
      ) : replaces ? (
        <p className="b2b-muted">
          {t(`نسخة معدّلة من الأتمتة المدمجة ${replaces}.`, `An edited copy of the built-in ${replaces}.`)}{" "}
          {builtinStillOn ? t("عند النشر يمكنك إيقاف المدمجة.", "When you publish you can turn the built-in off.") : t("المدمجة متوقفة.", "The built-in is off.")}
        </p>
      ) : null}

      <div className="fl-layout">
        {!readOnly ? (
          <aside className="fl-palette" aria-label={t("الخطوات", "Steps")}>
            <h3>{t("أضف خطوة", "Add a step")}</h3>
            <p className="b2b-muted">{t("تُضاف تحت الخطوة المحددة وتُربط بها.", "Added under the selected step and linked to it.")}</p>
            {PALETTE.map((kind) => (
              <button key={kind} type="button" className="fl-palette__item" style={{ ["--fl-accent" as string]: GROUP_COLOR[KIND_GROUP[kind]] }} onClick={() => addStep(kind)}>
                {t(KIND_LABEL[kind].ar, KIND_LABEL[kind].en)}
              </button>
            ))}
          </aside>
        ) : null}

        <div className="fl-canvas" dir="ltr">
          <ReactFlow
            nodes={shown}
            edges={shownEdges}
            nodeTypes={NODE_TYPES}
            onNodesChange={readOnly ? undefined : onNodesChange}
            onEdgesChange={readOnly ? undefined : onEdgesChange}
            onConnect={readOnly ? undefined : onConnect}
            onSelectionChange={({ nodes: sel }) => setSelected(sel[0]?.id ?? null)}
            nodesDraggable={!readOnly}
            nodesConnectable={!readOnly}
            elementsSelectable
            deleteKeyCode={readOnly ? null : ["Backspace", "Delete"]}
            fitView
            fitViewOptions={{ padding: 0.2, maxZoom: 1, minZoom: 0.6 }}
            minZoom={0.2}
          >
            <Background gap={24} />
            <Controls showInteractive={false} />
            <MiniMap pannable zoomable nodeColor={(n) => GROUP_COLOR[KIND_GROUP[(n.data as StepData).node.type]]} />
          </ReactFlow>
        </div>

        <aside className="fl-side">
          {current ? (
            <Inspector
              key={current.id}
              node={current.data.node}
              catalog={catalog.data}
              issues={issues.filter((i) => i.node === current.id)}
              readOnly={readOnly}
              onChange={(props) => updateProps(current.id, props)}
              onDelete={() => removeStep(current.id)}
            />
          ) : (
            <div className="fl-inspector">
              <p className="b2b-muted">{t("اختر خطوة لعرض إعداداتها.", "Select a step to see its settings.")}</p>
              {builtin ? null : <IssueList issues={issues} stale={dirty} onPick={(id) => setSelected(id)} />}
            </div>
          )}
        </aside>
      </div>

      {trace ? (
        <Card title={t("نتيجة المحاكاة", "Simulation result")} className="b2b-section" actions={<Button sm kind="ghost" label={t("إخفاء", "Hide")} onClick={() => setTrace(null)} />}>
          <SimTrace result={trace} />
        </Card>
      ) : null}

      {detail ? <Runs flowId={flowId} /> : null}

      {/* dialogs */}
      {dialog === "publish" ? (
        <PublishDialog
          errors={errors.length}
          dirty={dirty}
          pending={publish.isPending}
          error={publish.error && problem(publish.error)?.status !== 422 ? publish.error : null}
          rejected={publish.error && problem(publish.error)?.status === 422 ? problem(publish.error)!.message : null}
          onClose={() => setDialog(null)}
          replaces={builtinStillOn && switches.editable ? replaces : null}
          onPublish={(note, offBuiltin) => publish.mutate({ note, offBuiltin })}
        />
      ) : null}
      <ConfirmModal
        open={dialog === "pause" || dialog === "resume" || dialog === "archive"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog === "pause" ? t("إيقاف التدفق؟", "Pause the flow?") : dialog === "resume" ? t("استئناف التدفق؟", "Resume the flow?") : t("أرشفة التدفق؟", "Archive the flow?")}
        message={
          dialog === "resume"
            ? t("تبدأ تشغيلات جديدة مرة أخرى بالإصدار المنشور.", "New runs start again with the live version.")
            : t("لا تبدأ تشغيلات جديدة، والتشغيلات الحالية تتوقف عند خطوتها التالية.", "No new runs start, and runs in progress stop at their next step.")
        }
        confirmLabel={dialog === "pause" ? t("إيقاف", "Pause") : dialog === "resume" ? t("استئناف", "Resume") : t("أرشفة", "Archive")}
        tone={dialog === "resume" ? "primary" : "warning"}
        loading={status.isPending}
        onConfirm={() => status.mutate(dialog === "pause" ? "paused" : dialog === "resume" ? "published" : "archived")}
      />
      {dialog === "versions" && detail ? (
        <VersionsDialog
          flowId={flowId}
          dirty={dirty}
          revision={revision}
          onClose={() => setDialog(null)}
          onRestored={() => {
            setDialog(null);
            void onReload?.();
          }}
        />
      ) : null}
      {dialog === "simulate" && detail ? (
        <SimulateDialog
          flowId={flowId}
          graph={graph}
          onClose={() => setDialog(null)}
          onResult={(r) => {
            setTrace(r);
            setDialog(null);
          }}
        />
      ) : null}
      {dialog === "settings" ? (
        <Modal
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title={t("إعدادات التدفق", "Flow settings")}
          footer={<Button kind="primary" label={t("تم", "Done")} onClick={() => setDialog(null)} />}
        >
          <Field id="fl-name" label={t("الاسم", "Name")} value={meta.name} maxLength={120} onChange={(v) => (setMeta({ ...meta, name: v }), setMetaDirty(true))} />
          <Field id="fl-desc" type="textarea" rows={3} label={t("الوصف", "Description")} value={meta.description} maxLength={500} onChange={(v) => (setMeta({ ...meta, description: v }), setMetaDirty(true))} />
          <Field
            id="fl-cap"
            type="number"
            label={t("حد التشغيلات الجديدة يوميًا", "New runs per day (cap)")}
            value={meta.daily_cap}
            min={1}
            hint={t("يحمي من إرسال كثيف إن طابق المشغّل عددًا كبيرًا.", "Guards against a burst if the trigger matches many contacts.")}
            onChange={(v) => (setMeta({ ...meta, daily_cap: Math.max(1, Number(v) || 1) }), setMetaDirty(true))}
          />
          <p className="b2b-muted">{t("تُحفظ مع المسودة.", "Saved with the draft.")}</p>
        </Modal>
      ) : null}
      {dialog === "clone" && builtin ? (
        <CloneDialog title={builtin.title} pending={clone.isPending} onClose={() => setDialog(null)} onClone={(name) => clone.mutate(name)} />
      ) : null}
    </>
  );
}

function IssueList({ issues, stale, onPick }: { issues: Issue[]; stale: boolean; onPick: (node: string) => void }) {
  const t = useT();
  const lang = useLang();
  if (!issues.length) return <Alert kind="success" title={t("لا مشكلات في آخر حفظ.", "No problems at the last save.")} />;
  return (
    <>
      <h3 className="fl-side__title">{t("المشكلات", "Problems")}{stale ? <span className="b2b-muted"> · {t("حتى آخر حفظ", "as of the last save")}</span> : null}</h3>
      <ul className="fl-issues">
        {issues.map((i, n) => (
          <li key={`${i.code}:${n}`} data-level={i.level}>
            {i.node ? (
              <button type="button" className="fl-link" onClick={() => onPick(i.node!)}>
                <span className="b2b-mono">{i.node}</span>
              </button>
            ) : null}{" "}
            {issueText(i, lang)}
          </li>
        ))}
      </ul>
    </>
  );
}

function PublishDialog({ errors, dirty, pending, error, rejected, replaces, onClose, onPublish }: { errors: number; dirty: boolean; pending: boolean; error: unknown; rejected: string | null; replaces: string | null; onClose: () => void; onPublish: (note: string, offBuiltin: boolean) => void }) {
  const t = useT();
  const [note, setNote] = useState("");
  const [offBuiltin, setOffBuiltin] = useState(true);
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("نشر التدفق", "Publish the flow")}
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
          <Button kind="primary" icon="send" label={pending ? t("جارٍ النشر…", "Publishing…") : t("نشر", "Publish")} disabled={pending} onClick={() => onPublish(note, Boolean(replaces) && offBuiltin)} />
        </>
      }
    >
      <p>{t("التشغيلات الجديدة تستخدم هذا الإصدار. التشغيلات الجارية تكمل بإصدارها.", "New runs use this version. Runs in progress keep theirs.")}</p>
      {dirty ? <Alert kind="info" title={t("ستُحفظ التغييرات أولًا.", "Your changes are saved first.")} /> : null}
      {errors ? <Alert kind="warning" title={t(`آخر حفظ فيه ${errors} مشكلة تمنع النشر.`, `The last save has ${errors} problem(s) that block publishing.`)} /> : null}
      {rejected ? <Alert kind="danger" title={t("في التدفق مشكلات تمنع النشر.", "The flow has problems that block publishing.")}>{t("المشكلات معروضة على الخطوات.", "The problems are marked on the steps.")}</Alert> : null}
      <ErrorAlert error={error} />
      <Field id="fl-note" label={t("ملاحظة الإصدار (اختياري)", "Version note (optional)")} value={note} maxLength={300} onChange={setNote} />
      {replaces ? (
        <label className="tm-check" style={{ marginBlockStart: "var(--space-3)" }}>
          <input type="checkbox" checked={offBuiltin} onChange={(e) => setOffBuiltin(e.target.checked)} />
          <span>
            {t(`أوقف الأتمتة المدمجة ${replaces} بعد النشر`, `Turn the built-in ${replaces} off after publishing`)}
            <small>{t("حتى لا يتلقى العملاء الرسائل من الاثنين.", "So contacts don't get messages from both.")}</small>
          </span>
        </label>
      ) : null}
    </Modal>
  );
}

function VersionsDialog({ flowId, dirty, revision, onClose, onRestored }: { flowId: string; dirty: boolean; revision: number; onClose: () => void; onRestored: () => void }) {
  const t = useT();
  const versions = useQuery({ queryKey: flowKeys.versions(flowId), queryFn: () => flowsApi.versions(flowId) });
  const restore = useMutation({ mutationFn: (v: number) => flowsApi.restore(flowId, v, revision), onSuccess: onRestored });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={t("الإصدارات المنشورة", "Published versions")} size="lg">
      {dirty ? <Alert kind="warning" title={t("احفظ تغييراتك أو تخلَّ عنها قبل الاستعادة.", "Save or discard your changes before restoring.")} /> : null}
      {versions.isLoading ? <Loading /> : <ErrorAlert error={versions.error ?? restore.error} />}
      {versions.data && !versions.data.length ? <p className="b2b-muted">{t("لم يُنشر أي إصدار بعد.", "Nothing published yet.")}</p> : null}
      {versions.data?.length ? (
        <table className="ma-table">
          <thead>
            <tr><th>#</th><th>{t("نُشر", "Published")}</th><th>{t("ملاحظة", "Note")}</th><th /></tr>
          </thead>
          <tbody>
            {versions.data.map((v) => (
              <tr key={v.version}>
                <td className="ma-num">{v.version}</td>
                <td>{v.published_at ? formatDateTime(v.published_at) : "—"}{v.published_by ? ` · ${v.published_by}` : ""}</td>
                <td>{v.note ?? "—"}</td>
                <td><Button sm label={t("استعادة إلى المسودة", "Restore to draft")} disabled={dirty || restore.isPending} onClick={() => restore.mutate(v.version)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </Modal>
  );
}

function SimulateDialog({ flowId, graph, onClose, onResult }: { flowId: string; graph: FlowGraph; onClose: () => void; onResult: (r: SimResult) => void }) {
  const t = useT();
  const lang = useLang();
  const [tags, setTags] = useState("stage:lead");
  const [intent, setIntent] = useState(0);
  const [isLead, setIsLead] = useState(true);
  const [events, setEvents] = useState<SimEvent[]>([]);
  const run = useMutation({
    mutationFn: () => flowsApi.simulate(flowId, { graph, tags: tags.split(/[,\s]+/).filter(Boolean), intent, is_lead: isLead, events }),
    onSuccess: onResult,
  });
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("محاكاة لجهة اتصال تجريبية", "Simulate a sample contact")}
      description={t("تشغيل جاف على المسودة الحالية: لا يُرسل شيء.", "A dry run of the current draft: nothing is sent.")}
      size="lg"
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
          <Button kind="primary" icon="play" label={run.isPending ? t("جارٍ…", "Running…") : t("تشغيل", "Run")} disabled={run.isPending} onClick={() => run.mutate()} />
        </>
      }
    >
      <ErrorAlert error={run.error} />
      <Field id="sim-tags" label={t("وسوم جهة الاتصال", "Contact tags")} value={tags} dir="ltr" onChange={setTags} />
      <div className="fl-row">
        <Field id="sim-intent" type="number" label={t("درجة الاهتمام", "Intent score")} value={intent} min={0} onChange={(v) => setIntent(Number(v) || 0)} />
        <Field
          id="sim-lead"
          label={t("عميل محتمل في CRM", "CRM lead")}
          value={isLead ? "yes" : "no"}
          options={[
            ["yes", t("نعم", "Yes")],
            ["no", t("لا (زائر)", "No (visitor)")],
          ]}
          onChange={(v) => setIsLead(v === "yes")}
        />
      </div>
      <h4>{t("أحداث أثناء التشغيل", "Events during the run")}</h4>
      {events.map((e, i) => (
        <div className="fl-row" key={i}>
          <Field
            id={`sim-on-${i}`}
            label={t("النوع", "Kind")}
            value={e.on}
            options={(["signal", "event", "tag_added"] as const).map((o): [string, string] => [o, ON_LABEL[o][lang]])}
            onChange={(v) => setEvents(events.map((x, j) => (j === i ? { ...x, on: v as SimEvent["on"] } : x)))}
          />
          <Field id={`sim-value-${i}`} label={t("القيمة", "Value")} value={e.value} dir="ltr" onChange={(v) => setEvents(events.map((x, j) => (j === i ? { ...x, value: v } : x)))} />
          <Field id={`sim-hours-${i}`} type="number" label={t("بعد (ساعات)", "After (hours)")} value={e.after_hours} min={0} onChange={(v) => setEvents(events.map((x, j) => (j === i ? { ...x, after_hours: Number(v) || 0 } : x)))} />
          <Button sm kind="ghost" icon="x" label={t("حذف", "Remove")} onClick={() => setEvents(events.filter((_, j) => j !== i))} />
        </div>
      ))}
      <Button sm icon="plus" label={t("أضف حدثًا", "Add an event")} disabled={events.length >= 20} onClick={() => setEvents([...events, { on: "signal", value: "visited_pricing", after_hours: 24 }])} />
    </Modal>
  );
}

const ENDED: Record<string, { ar: string; en: string }> = {
  exit: { ar: "وصل إلى النهاية", en: "Reached an exit" },
  end: { ar: "انتهى (خطوة بلا تالٍ)", en: "Ended (a step with no next)" },
  not_admitted: { ar: "لم يدخل: شروط البداية لا تنطبق", en: "Not admitted: the trigger's rules exclude this contact" },
  invalid: { ar: "التدفق فيه أخطاء", en: "The flow has errors" },
  step_limit: { ar: "تجاوز حد الخطوات", en: "Step limit reached" },
};

function SimTrace({ result }: { result: SimResult }) {
  const t = useT();
  const lang = useLang();
  const ended = ENDED[result.ended]?.[lang] ?? (result.ended.startsWith("stopped:") ? t(`توقف: ${result.ended.slice(8)}`, `Stopped: ${result.ended.slice(8)}`) : result.ended);
  return (
    <>
      <p>
        <strong>{ended}</strong>
        {result.hours ? <span className="b2b-muted"> · {t("المدة", "duration")} {result.hours}{t("س", "h")}</span> : null}
      </p>
      {result.steps.length ? (
        <ol className="b2b-timeline">
          {result.steps.map((s, i) => (
            <li key={`${s.node}:${i}`} className="b2b-timeline__item" data-status="succeeded">
              <bdi className="ma-num">+{s.at_hours}{t("س", "h")}</bdi> <strong>{t(KIND_LABEL[s.type].ar, KIND_LABEL[s.type].en)}</strong> <span className="b2b-mono b2b-muted">{s.node}</span>
              {s.detail ? <span> · <bdi>{s.detail}</bdi></span> : null}
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

function Runs({ flowId }: { flowId: string }) {
  const t = useT();
  const client = useQueryClient();
  const canPublish = useCan("flows.publish");
  const runs = useQuery({ queryKey: flowKeys.runs(flowId), queryFn: () => flowsApi.runs(flowId), refetchInterval: 30_000 });
  const [cancelling, setCancelling] = useState<string | null>(null);
  const cancel = useMutation({
    mutationFn: (id: string) => crm.cancelRun(id),
    onSuccess: () => {
      setCancelling(null);
      toast.success(t("طُلب إلغاء التشغيل.", "Cancellation requested."));
      void client.invalidateQueries({ queryKey: flowKeys.runs(flowId) });
    },
  });
  return (
    <Card title={t("التشغيلات", "Runs")} className="b2b-section" flush>
      {runs.isLoading ? <Loading /> : <ErrorAlert error={runs.error ?? cancel.error} />}
      {runs.data && !runs.data.length ? <p className="b2b-muted" style={{ padding: "var(--space-4)" }}>{t("لا تشغيلات بعد. تبدأ عندما يطابق المشغّل جهة اتصال بعد النشر.", "No runs yet. They start when the trigger matches a contact after publishing.")}</p> : null}
      {runs.data?.length ? (
        <table className="ma-table">
          <thead>
            <tr><th>{t("جهة الاتصال", "Contact")}</th><th>{t("الحالة", "Status")}</th><th>{t("الخطوة", "Step")}</th><th>{t("التفاصيل", "Detail")}</th><th>{t("بدأ", "Started")}</th><th /></tr>
          </thead>
          <tbody>
            {runs.data.map((r) => (
              <tr key={r.workflow_id}>
                <td>{r.email ?? <span className="b2b-mono">{r.email_key.slice(0, 10)}…</span>}{r.company ? <div className="b2b-muted">{r.company}</div> : null}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="b2b-mono">{r.current_step ?? "—"}</td>
                <td>{r.detail ?? "—"}</td>
                <td>{formatDateTime(r.started_at)}</td>
                <td>{canPublish && r.status === "running" ? <Button sm kind="ghost" label={t("إلغاء", "Cancel")} onClick={() => setCancelling(r.workflow_id)} /> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <ConfirmModal
        open={cancelling !== null}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={t("إلغاء هذا التشغيل؟", "Cancel this run?")}
        message={t("لن تُرسل له خطوات أخرى من هذا التدفق.", "This contact gets no more steps from this flow.")}
        confirmLabel={t("إلغاء التشغيل", "Cancel run")}
        tone="danger"
        loading={cancel.isPending}
        onConfirm={() => cancelling && cancel.mutate(cancelling)}
      />
    </Card>
  );
}

function CloneDialog({ title, pending, onClose, onClone }: { title: string; pending: boolean; onClose: () => void; onClone: (name: string) => void }) {
  const t = useT();
  const [name, setName] = useState(`${title} (${t("نسخة", "copy")})`);
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("نسخ كتدفق مخصص", "Clone as a custom flow")}
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
          <Button kind="primary" label={pending ? t("جارٍ…", "Working…") : t("نسخ", "Clone")} disabled={pending || !name.trim()} onClick={() => onClone(name.trim())} />
        </>
      }
    >
      <p>{t("تبقى الأتمتة المدمجة تعمل كما هي. أوقفها من مفاتيح التشغيل إن أردت أن يحل التدفق المخصص محلها.", "The built-in keeps running as is. Switch it off in Runtime switches if the custom flow should replace it.")}</p>
      <Field id="clone-name" label={t("اسم التدفق", "Flow name")} value={name} maxLength={120} onChange={setName} />
    </Modal>
  );
}
