import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";

import { useLang, useT } from "@/lib/i18n";
import { GROUP_COLOR, HANDLES, HANDLE_LABEL, KIND_GROUP, KIND_LABEL, afterText, issueText, summary, type StepData } from "@/features/flows/model";

/** One step on the canvas: coloured by its job, with one labelled exit per outcome. */
export function StepNode({ data, selected }: NodeProps<Node<StepData>>) {
  const t = useT();
  const lang = useLang();
  const { node, issues, trace } = data;
  const group = KIND_GROUP[node.type];
  const handles = HANDLES[node.type];
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");
  const label = KIND_LABEL[node.type];
  return (
    <div
      className="fl-node"
      dir={lang === "ar" ? "rtl" : "ltr"}
      data-group={group}
      data-selected={selected || undefined}
      data-error={errors.length ? true : undefined}
      data-trace={trace ? true : undefined}
      style={{ ["--fl-accent" as string]: GROUP_COLOR[group] }}
    >
      {node.type !== "trigger" ? <Handle type="target" position={Position.Top} className="fl-handle" /> : null}
      <div className="fl-node__head">
        <span className="fl-node__kind">{t(label.ar, label.en)}</span>
        {trace ? <span className="fl-node__trace">{afterText(trace.at, t)}</span> : null}
        {errors.length ? (
          <span className="fl-node__flag fl-node__flag--error" title={errors.map((e) => issueText(e, lang)).join("\n")}>
            {errors.length}
          </span>
        ) : warnings.length ? (
          <span className="fl-node__flag" title={warnings.map((e) => issueText(e, lang)).join("\n")}>!</span>
        ) : null}
      </div>
      <div className="fl-node__summary" dir="auto">{summary(node, t)}</div>
      {handles.length ? (
        <div className="fl-node__exits">
          {handles.map((h, i) => (
            <span key={h} className="fl-node__exit" style={{ left: `${((i + 1) / (handles.length + 1)) * 100}%` }}>
              {handles.length > 1 ? t(HANDLE_LABEL[h].ar, HANDLE_LABEL[h].en) : null}
            </span>
          ))}
        </div>
      ) : null}
      {handles.map((h, i) => (
        <Handle
          key={h}
          id={h}
          type="source"
          position={Position.Bottom}
          className="fl-handle"
          style={{ left: `${((i + 1) / (handles.length + 1)) * 100}%` }}
          aria-label={t(HANDLE_LABEL[h].ar, HANDLE_LABEL[h].en)}
        />
      ))}
    </div>
  );
}
