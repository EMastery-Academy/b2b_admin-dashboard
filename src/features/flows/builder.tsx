import { useState, type ReactNode } from "react";
import { Background, Controls, MiniMap, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { Alert } from "@/components/ui/kit";
import type { FlowGraph, Issue, NodeKind, SimResult } from "@/lib/api/flows";
import { useLang, useT } from "@/lib/i18n";
import { GROUP_COLOR, HANDLE_LABEL, KIND_GROUP, KIND_LABEL, afterText, issueText, summary, type StepData } from "@/features/flows/model";
import { NODE_TYPES } from "@/features/flows/node-types";
import type { GraphEditor } from "@/features/flows/use-graph-editor";

/** Palette, canvas and side panel. `inspector` shows the selected step; `overview` replaces it when none is. */
export function GraphBuilder({ editor, palette, inspector, overview }: { editor: GraphEditor; palette: NodeKind[]; inspector: ReactNode; overview?: ReactNode }) {
  const t = useT();
  const { readOnly, nodes, issues } = editor;
  // A long journey opens on its first steps, at a size that can be read.
  const [opening] = useState(() => {
    const top = [...nodes].sort((a, b) => a.position.y - b.position.y);
    const tall = top.length > 1 && top[top.length - 1].position.y - top[0].position.y > 1000;
    return tall ? top.slice(0, 5).map((n) => ({ id: n.id })) : undefined;
  });
  return (
    <div className="fl-layout">
      {!readOnly ? (
        <aside className="fl-palette" aria-label={t("الخطوات", "Steps")}>
          <h3>{t("أضف خطوة", "Add a step")}</h3>
          <p className="b2b-muted">{t("تُضاف تحت الخطوة المحددة وتُربط بها.", "Added under the selected step and linked to it.")}</p>
          {palette.map((kind) => (
            <button key={kind} type="button" className="fl-palette__item" style={{ ["--fl-accent" as string]: GROUP_COLOR[KIND_GROUP[kind]] }} onClick={() => editor.addStep(kind)}>
              {t(KIND_LABEL[kind].ar, KIND_LABEL[kind].en)}
            </button>
          ))}
        </aside>
      ) : null}

      <div className="fl-canvas" dir="ltr">
        <ReactFlow
          nodes={nodes}
          edges={editor.edges}
          nodeTypes={NODE_TYPES}
          onNodesChange={readOnly ? undefined : editor.onNodesChange}
          onEdgesChange={readOnly ? undefined : editor.onEdgesChange}
          onConnect={readOnly ? undefined : editor.onConnect}
          onSelectionChange={({ nodes: sel }) => editor.select(sel[0]?.id ?? null)}
          onBeforeDelete={async ({ nodes: gone }) => {
            if (!gone.length) return true; // a link
            for (const n of gone) editor.removeStep(n.id);
            return false;
          }}
          nodesDraggable={!readOnly}
          nodesConnectable={!readOnly}
          elementsSelectable
          deleteKeyCode={readOnly ? null : ["Backspace", "Delete"]}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1, minZoom: 0.6, nodes: opening }}
          minZoom={0.2}
        >
          <Background gap={24} />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable nodeColor={(n) => GROUP_COLOR[KIND_GROUP[(n.data as StepData).node.type]]} />
        </ReactFlow>
      </div>

      <aside className="fl-side">
        {inspector ?? (
          <div className="fl-inspector">
            <p className="b2b-muted">{t("اختر خطوة لعرض إعداداتها.", "Select a step to see its settings.")}</p>
            {overview}
            {readOnly && !issues.length ? null : <IssueList issues={issues} stale={editor.changed} onPick={editor.select} />}
          </div>
        )}
      </aside>
    </div>
  );
}

export function IssueList({ issues, stale, onPick }: { issues: Issue[]; stale: boolean; onPick: (node: string) => void }) {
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

const ENDED: Record<string, { ar: string; en: string }> = {
  exit: { ar: "وصل إلى النهاية", en: "Reached an exit" },
  end: { ar: "انتهى (خطوة بلا تالٍ)", en: "Ended (a step with no next)" },
  not_admitted: { ar: "لم يدخل: شروط البداية لا تنطبق", en: "Not admitted: the trigger's rules exclude this contact" },
  moved: { ar: "انتقل إلى حالة جديدة، ولها رحلتها", en: "Moved to a new status, which starts its own run" },
  invalid: { ar: "التدفق فيه أخطاء", en: "The flow has errors" },
  step_limit: { ar: "تجاوز حد الخطوات", en: "Step limit reached" },
};

/** `graph`: names each step by its settings instead of its id. */
export function SimTrace({ result, graph }: { result: SimResult; graph?: FlowGraph }) {
  const t = useT();
  const lang = useLang();
  const named = new Map(graph?.nodes.map((n) => [n.id, summary(n, t)]));
  const ended = ENDED[result.ended]?.[lang] ?? (result.ended.startsWith("stopped:") ? t(`توقف: ${result.ended.slice(8)}`, `Stopped: ${result.ended.slice(8)}`) : result.ended);
  return (
    <>
      <p>
        <strong>{ended}</strong>
        {result.hours ? <span className="b2b-muted"> · {t("المدة", "duration")} {afterText(result.hours, t).slice(1)}</span> : null}
      </p>
      {result.steps.length ? (
        <ol className="b2b-timeline">
          {result.steps.map((s, i) => (
            <li key={`${s.node}:${i}`} className="b2b-timeline__item" data-status="succeeded">
              <bdi className="ma-num">{afterText(s.at_hours, t)}</bdi> <strong>{t(KIND_LABEL[s.type].ar, KIND_LABEL[s.type].en)}</strong> {graph ? <span className="b2b-muted">{named.get(s.node)}</span> : <span className="b2b-mono b2b-muted">{s.node}</span>}
              {s.detail && (!graph || s.type === "condition" || s.type === "split" || s.type === "wait_meeting") ? <span> · <bdi>{HANDLE_LABEL[s.detail] ? t(HANDLE_LABEL[s.detail].ar, HANDLE_LABEL[s.detail].en) : s.detail}</bdi></span> : null}
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

