/* oxlint-disable react/only-export-components -- the issues context lives with the fields that read it */
import { createContext, use, useId, type ReactNode } from "react";

import { Button, IconButton } from "@/components/ui/kit";
import type { AssessmentIssue } from "@/lib/api/assessments";
import { useT } from "@/lib/i18n";
import { move, replaceAt, without } from "./draft";

export const EditorContext = createContext<{
  issues: AssessmentIssue[];
  readOnly: boolean;
  /** Edits are on their way: the server's issues may be about the text before them. */
  pending: boolean;
}>({ issues: [], readOnly: false, pending: false });

/** The message of the first issue at exactly this place in the draft. Filled in just now = no longer an issue, until the server says so. */
export function useIssue(path: string, value?: string): string | undefined {
  const { issues, pending } = use(EditorContext);
  return pending && value?.trim() ? undefined : issues.find((issue) => issue.path === path)?.message;
}

export function IssueText({ path, id, value }: { path: string; id?: string; value?: string }) {
  const issue = useIssue(path, value);
  return issue ? <span className="ma-help as-issue" id={id}>{issue}</span> : null;
}

type FieldProps = { label: string; path: string; hint?: ReactNode };

export function TextField({ label, path, hint, value, onChange, rows, ltr, placeholder }: FieldProps & { value: string; onChange: (value: string) => void; rows?: number; ltr?: boolean; placeholder?: string }) {
  const id = useId();
  const { readOnly } = use(EditorContext);
  const issue = useIssue(path, value);
  const shared = {
    id,
    value,
    readOnly,
    placeholder,
    dir: ltr ? "ltr" : "auto",
    // An empty field is unfinished, not wrong.
    "aria-invalid": Boolean(issue && value.trim()),
    "aria-describedby": issue ? `${id}-issue` : undefined,
  } as const;
  return (
    <div className="ma-field es-field">
      <label className="ma-label" htmlFor={id}>{label}</label>
      {rows ? (
        <textarea {...shared} rows={rows} className="ma-input es-input es-textarea" onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...shared} className="ma-input es-input" onChange={(e) => onChange(e.target.value)} />
      )}
      <IssueText path={path} id={`${id}-issue`} value={value} />
      {hint ? <span className="ma-help">{hint}</span> : null}
    </div>
  );
}

/** An empty box is kept as null, so the server can say what is missing. */
export function NumberField({ label, path, hint, value, onChange, min, max, compact }: FieldProps & { value: number | null | undefined; onChange: (value: number) => void; min: number; max: number; compact?: boolean }) {
  const id = useId();
  const { readOnly } = use(EditorContext);
  const issue = useIssue(path);
  const input = (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      className="ma-input es-input es-input--num"
      min={min}
      max={max}
      value={value ?? ""}
      readOnly={readOnly}
      aria-label={compact ? label : undefined}
      aria-invalid={Boolean(issue)}
      title={compact ? (issue ?? label) : undefined}
      onChange={(e) => onChange((e.target.value === "" ? null : Math.round(Number(e.target.value))) as number)}
    />
  );
  if (compact) return input;
  return (
    <div className="ma-field es-field">
      <label className="ma-label" htmlFor={id}>{label}</label>
      {input}
      <IssueText path={path} />
      {hint ? <span className="ma-help">{hint}</span> : null}
    </div>
  );
}

export function NativeSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const id = useId();
  const { readOnly } = use(EditorContext);
  return (
    <div className="ma-field es-field">
      <label className="ma-label" htmlFor={id}>{label}</label>
      <select id={id} className="ma-input es-input" value={value} disabled={readOnly} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

export function RowTools({ index, count, onMove, onRemove, removeHint, children }: { index: number; count: number; onMove: (delta: number) => void; onRemove: () => void; /** Why it can't be removed. */ removeHint?: string; children?: ReactNode }) {
  const t = useT();
  if (use(EditorContext).readOnly) return null;
  return (
    <span className="nf-tools">
      {children}
      <IconButton icon="up" label={t("لأعلى", "Move up")} onClick={() => onMove(-1)} disabled={index === 0} />
      <IconButton icon="down" label={t("لأسفل", "Move down")} onClick={() => onMove(1)} disabled={index === count - 1} />
      <IconButton icon="trash" label={removeHint ?? t("حذف", "Delete")} onClick={onRemove} disabled={Boolean(removeHint)} />
    </span>
  );
}

export function AddButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return use(EditorContext).readOnly ? null : <Button kind="ghost" sm icon="plus" className="as-add" label={label} onClick={onClick} disabled={disabled} />;
}

/** A list of short texts (benefits, steps). */
export function LinesField({ label, path, values, onChange, addLabel, max }: { label: string; path: string; values: string[]; onChange: (values: string[]) => void; addLabel: string; max: number }) {
  const { readOnly } = use(EditorContext);
  return (
    <fieldset className="nf-list">
      <legend className="ma-label">{label}</legend>
      {values.map((value, i) => (
        <div key={i}>
          <div className="nf-list__row">
            <input className="ma-input es-input" dir="auto" aria-label={`${label} ${i + 1}`} value={value} readOnly={readOnly} onChange={(e) => onChange(values.map((v, k) => (k === i ? e.target.value : v)))} />
            <RowTools index={i} count={values.length} onMove={(d) => onChange(move(values, i, d))} onRemove={() => onChange(without(values, i))} />
          </div>
          <IssueText path={`${path}/${i}`} value={value} />
        </div>
      ))}
      <AddButton label={addLabel} disabled={values.length >= max} onClick={() => onChange([...values, ""])} />
    </fieldset>
  );
}

/** Rows with an id and a label (axes, team sizes). */
export function LabelsField<T extends { id: string; label: string }>({ label, path, rows, onChange, onRemove, removeHint, onAdd, addLabel, max }: {
  label: string;
  path: string;
  rows: T[];
  onChange: (rows: T[]) => void;
  onRemove: (index: number) => void;
  removeHint: (row: T) => string | undefined;
  onAdd: () => void;
  addLabel: string;
  max: number;
}) {
  const { readOnly } = use(EditorContext);
  return (
    <fieldset className="nf-list">
      <legend className="ma-label">{label}</legend>
      {rows.map((row, i) => (
        <div key={row.id}>
          <div className="nf-list__row">
            <input className="ma-input es-input" dir="auto" aria-label={`${label} ${i + 1}`} value={row.label} readOnly={readOnly} onChange={(e) => onChange(replaceAt(rows, i, { label: e.target.value } as Partial<T>))} />
            <RowTools index={i} count={rows.length} onMove={(d) => onChange(move(rows, i, d))} onRemove={() => onRemove(i)} removeHint={removeHint(row)} />
          </div>
          <IssueText path={`${path}/${i}/label`} value={row.label} />
          <IssueText path={`${path}/${i}`} />
        </div>
      ))}
      <IssueText path={path} />
      <AddButton label={addLabel} disabled={rows.length >= max} onClick={onAdd} />
    </fieldset>
  );
}
