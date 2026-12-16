import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addEdge, useEdgesState, useNodesState, type Connection, type Edge, type Node } from "@xyflow/react";

import { ApiError } from "@/lib/api/client";
import type { FlowGraph, Issue, NodeKind, SimResult } from "@/lib/api/flows";
import { useT } from "@/lib/i18n";
import { HANDLES, HANDLE_LABEL, SHORT, defaults, edgeOf, fromFlow, newId, toFlow, type StepData } from "@/features/flows/model";

export function problem(error: unknown): { status: number; errors: Issue[]; current?: number; message: string } | null {
  if (!(error instanceof ApiError)) return null;
  const d = error.details.detail as { errors?: Issue[]; current_revision?: number; message?: string } | string | undefined;
  if (typeof d === "object" && d) return { status: error.status, errors: d.errors ?? [], current: d.current_revision, message: d.message ?? error.message };
  return { status: error.status, errors: [], message: typeof d === "string" ? d : error.message };
}

const STEP_GAP = 150;

type Options = { initialGraph: FlowGraph; initialIssues: Issue[]; initialRevision: number; readOnly: boolean };

/** The canvas state of one graph: steps, links, selection, problems and the last dry run.
 *  Shared by the custom flows and the sales journeys. */
export function useGraphEditor({ initialGraph, initialIssues, initialRevision, readOnly }: Options) {
  const t = useT();
  const initial = useMemo(() => toFlow(initialGraph, initialIssues, readOnly), [initialGraph, initialIssues, readOnly]);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<StepData>>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges);
  const [issues, setIssues] = useState<Issue[]>(initialIssues);
  const [revision, setRevision] = useState(initialRevision);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(initialGraph));
  const [selected, setSelected] = useState<string | null>(null);
  const [trace, setTrace] = useState<SimResult | null>(null);

  const graph = useMemo(() => fromFlow(nodes, edges), [nodes, edges]);
  const graphJson = useMemo(() => JSON.stringify(graph), [graph]);
  const changed = !readOnly && graphJson !== savedJson;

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
    const linkOf = (h: string) => edges.find((e) => e.source === from?.id && (e.sourceHandle ?? "next") === h);
    const free = exits.find((h) => !linkOf(h));
    // Under a step that already has a next one: put the new step between the two.
    const onward = HANDLES[kind][0];
    const between = !free && exits.length === 1 && onward ? linkOf(exits[0]) : undefined;
    // A branch's steps go under their own exit: left for the first, right for the second.
    const shift = free && exits.length > 1 ? (exits.indexOf(free) - (exits.length - 1) / 2) * 280 : 0;
    const y = (from ? from.position.y : 0) + STEP_GAP;
    const node = { id, type: kind, props: defaults(kind), position: { x: (from ? from.position.x : 0) + shift, y } };
    setNodes((ns) => [
      ...ns.map((n) => ({ ...n, selected: false, position: between && n.position.y >= y - 30 ? { ...n.position, y: n.position.y + STEP_GAP } : n.position })),
      { ...toFlow({ schema_version: 1, nodes: [node], edges: [] }, [], false).nodes[0], selected: true },
    ]);
    const handle = free ?? (between ? exits[0] : undefined);
    if (from && handle)
      setEdges((eds) => [
        ...eds.filter((e) => e.id !== between?.id),
        edgeOf({ id: `e-${from.id}-${handle}-${id}`, source: from.id, target: id, handle }),
        ...(between ? [edgeOf({ id: `e-${id}-${onward}-${between.target}`, source: id, target: between.target, handle: onward })] : []),
      ]);
    setSelected(id);
  }

  function updateProps(id: string, props: Record<string, unknown>) {
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, node: { ...n.data.node, props } } } : n)));
  }

  /** Deleting a step in the middle joins the one before it to the one after it. */
  function removeStep(id: string) {
    setNodes((ns) => ns.filter((n) => n.id !== id));
    setEdges((eds) => {
      const out = eds.filter((e) => e.source === id && e.target !== id);
      const next = out.length === 1 ? out[0].target : null;
      return eds
        .filter((e) => e.source !== id && (e.target !== id || (next !== null && e.source !== next)))
        .map((e) => (e.target === id ? edgeOf({ id: `e-${e.source}-${e.sourceHandle ?? "next"}-${next}`, source: e.source, target: next!, handle: e.sourceHandle ?? "next" }) : e));
    });
    setSelected(null);
  }

  const current = nodes.find((n) => n.id === selected);
  const saved = (out: { draft_revision: number; issues: Issue[] }) => {
    setRevision(out.draft_revision);
    setIssues(out.issues);
    setSavedJson(graphJson);
  };

  return {
    readOnly, nodes: shown, edges: shownEdges, onNodesChange, onEdgesChange, onConnect,
    graph, changed, revision, saved, issues, setIssues, trace, setTrace,
    current: current?.data.node ?? null, select: setSelected, addStep, updateProps, removeStep,
  };
}

export type GraphEditor = ReturnType<typeof useGraphEditor>;

/** Cmd/Ctrl+S saves, and leaving the page with unsaved changes asks first. */
export function useSaveGuard(dirty: boolean, save: () => void) {
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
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
}
