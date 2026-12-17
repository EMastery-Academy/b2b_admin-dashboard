import { useMemo, useState } from "react";

import { Badge, Button, IconButton } from "@/components/ui/kit";
import type { NeedsDoc, NeedsIssue, NeedsOption, NeedsQuestion, NeedsRow, NeedsStep } from "@/lib/api/crm";
import { useT } from "@/lib/i18n";

const TYPE_LABEL: Record<string, [string, string]> = {
  text: ["نص قصير", "Short text"],
  email: ["بريد", "Email"],
  phone: ["جوال", "Phone"],
  date: ["تاريخ", "Date"],
  textarea: ["نص طويل", "Long text"],
  single: ["اختيار واحد", "Single choice"],
  multi: ["اختيار متعدد", "Multiple choice"],
  count_table: ["جدول أعداد", "Count table"],
  importance_matrix: ["مصفوفة أهمية", "Importance matrix"],
  scale: ["مقياس 1–5", "Scale 1–5"],
  rank: ["ترتيب", "Ranking"],
  info: ["بطاقة تعريفية", "Info card"],
};
const SECTIONS = ["00", "01", "02", "03", "04", "05"];
const NEW_TYPES = ["text", "textarea", "single", "multi", "scale", "date"] as const;
const CHOICE = new Set(["single", "multi"]);
const ROWS = new Set(["count_table", "importance_matrix", "rank"]);

/** Ids for things made here: never collide with the template's (they don't start with "c"). */
function newId(prefix: "c" | "cs" | "o"): string {
  const rand = Math.random().toString(36).slice(2, 8).replace(/[^a-z0-9]/g, "x");
  return `${prefix}_${rand}`;
}
const isCustom = (id: string) => id.startsWith("c_") || id.startsWith("cs_");

type Located = { step: number; question?: number; message: string; path: string };

/** JSON-pointer issues (`/steps/3/questions/2/label`) placed on their step and question. */
function locate(issues: NeedsIssue[]): Located[] {
  return issues.map((i) => {
    const m = /^\/(?:doc\/)?steps\/(\d+)(?:\/questions\/(\d+))?/.exec(i.path);
    return { step: m ? Number(m[1]) : -1, question: m?.[2] !== undefined ? Number(m[2]) : undefined, message: i.message, path: i.path };
  });
}

function move<T>(list: T[], i: number, delta: number): T[] {
  const j = i + delta;
  if (j < 0 || j >= list.length) return list;
  const next = list.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function FormEditor({
  doc,
  onChange,
  issues = [],
  readOnly = false,
  onFocusStep,
}: {
  doc: NeedsDoc;
  onChange: (doc: NeedsDoc) => void;
  issues?: NeedsIssue[];
  readOnly?: boolean;
  /** The step being edited, so the preview can show it. */
  onFocusStep?: (stepId: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const located = useMemo(() => locate(issues), [issues]);
  const steps = doc.steps;

  const setSteps = (next: NeedsStep[]) => onChange({ ...doc, steps: next });
  const setStep = (i: number, patch: Partial<NeedsStep>) => setSteps(steps.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  // Questions before a step's own: show_if may only point back.
  const choiceQuestions = (upTo: number, qIndex: number) =>
    steps
      .slice(0, upTo + 1)
      .flatMap((s, si) => s.questions.filter((q, qi) => CHOICE.has(q.type) && (si < upTo || qi < qIndex)));

  const addStep = () => {
    const last = steps[steps.length - 1];
    const step: NeedsStep = { id: newId("cs"), section: last?.section ?? "05", title: t("خطوة جديدة", "New step"), questions: [] };
    setSteps([...steps, step]);
    setOpen(step.id);
  };

  return (
    <div className="nf">
      {located.length ? (
        <div className="nf-issues" role="alert">
          <strong>{t("صحّحوا قبل الحفظ:", "Fix before it saves:")}</strong>
          <ul>
            {located.map((l, k) => (
              <li key={k}>
                {l.step >= 0 && steps[l.step] ? (
                  <button type="button" className="nf-link" onClick={() => setOpen(steps[l.step].id)}>
                    {steps[l.step].title}
                    {l.question !== undefined && steps[l.step].questions[l.question]
                      ? ` › ${steps[l.step].questions[l.question].code ?? ""} ${steps[l.step].questions[l.question].label.slice(0, 40)}`
                      : ""}
                  </button>
                ) : null}{" "}
                {l.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <ol className="nf-steps">
        {steps.map((step, i) => {
          const isOpen = open === step.id;
          const stepIssues = located.filter((l) => l.step === i);
          const visibleCount = step.questions.filter((q) => !q.hidden && q.type !== "info").length;
          return (
            <li key={step.id} className={`nf-step${step.hidden ? " is-hidden" : ""}${stepIssues.length ? " is-invalid" : ""}`}>
              <div className="nf-step__head">
                <button
                  type="button"
                  className="nf-step__toggle"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setOpen(isOpen ? null : step.id);
                    if (!isOpen) onFocusStep?.(step.id);
                  }}
                >
                  <span className="nf-step__no">{step.section}</span>
                  <span className="nf-step__title">{step.title}</span>
                  <span className="b2b-muted">
                    {visibleCount} {t("سؤال", "questions")}
                  </span>
                  {step.hidden ? <Badge def={{ label: { ar: "مخفية", en: "Hidden" }, tone: "neutral" }} /> : null}
                  {stepIssues.length ? <Badge def={{ label: { ar: `${stepIssues.length} خطأ`, en: `${stepIssues.length} issues` }, tone: "danger" }} /> : null}
                </button>
                {readOnly ? null : (
                  <span className="nf-tools">
                    <IconButton icon={step.hidden ? "eye" : "eyeOff"} label={step.hidden ? t("إظهار الخطوة", "Show step") : t("إخفاء الخطوة", "Hide step")} onClick={() => setStep(i, { hidden: !step.hidden || undefined })} />
                    <IconButton icon="up" label={t("لأعلى", "Move up")} onClick={() => setSteps(move(steps, i, -1))} disabled={i === 0} />
                    <IconButton icon="down" label={t("لأسفل", "Move down")} onClick={() => setSteps(move(steps, i, 1))} disabled={i === steps.length - 1} />
                    {isCustom(step.id) ? <IconButton icon="trash" label={t("حذف الخطوة", "Delete step")} onClick={() => setSteps(steps.filter((_, k) => k !== i))} /> : null}
                  </span>
                )}
              </div>

              {isOpen ? (
                <div className="nf-step__body">
                  <div className="nf-grid">
                    <TextInput id={`${step.id}-title`} label={t("عنوان الخطوة", "Step title")} value={step.title} onChange={(v) => setStep(i, { title: v })} readOnly={readOnly} />
                    <label className="ma-field es-field">
                      <span className="ma-label">{t("القسم", "Section")}</span>
                      <select className="ma-input es-input" value={step.section} disabled={readOnly} onChange={(e) => setStep(i, { section: e.target.value })}>
                        {SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </label>
                  </div>
                  <TextInput id={`${step.id}-sub`} label={t("وصف قصير", "Subtitle")} value={step.subtitle ?? ""} onChange={(v) => setStep(i, { subtitle: v || undefined })} readOnly={readOnly} />

                  <ol className="nf-qs">
                    {step.questions.map((q, qi) => (
                      <QuestionRow
                        key={q.id}
                        q={q}
                        first={qi === 0}
                        last={qi === step.questions.length - 1}
                        readOnly={readOnly}
                        issues={located.filter((l) => l.step === i && l.question === qi)}
                        conditions={choiceQuestions(i, qi)}
                        onChange={(next) => setStep(i, { questions: step.questions.map((x, k) => (k === qi ? next : x)) })}
                        onMove={(d) => setStep(i, { questions: move(step.questions, qi, d) })}
                        onDelete={() => setStep(i, { questions: step.questions.filter((_, k) => k !== qi) })}
                      />
                    ))}
                  </ol>
                  {readOnly ? null : <AddQuestion onAdd={(q) => setStep(i, { questions: [...step.questions, q] })} />}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {readOnly ? null : <Button kind="ghost" sm icon="plus" label={t("إضافة خطوة", "Add step")} onClick={addStep} />}
    </div>
  );
}

function QuestionRow({
  q,
  first,
  last,
  readOnly,
  issues,
  conditions,
  onChange,
  onMove,
  onDelete,
}: {
  q: NeedsQuestion;
  first: boolean;
  last: boolean;
  readOnly: boolean;
  issues: Located[];
  conditions: NeedsQuestion[];
  onChange: (q: NeedsQuestion) => void;
  onMove: (delta: number) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<NeedsQuestion>) => {
    const next = { ...q, ...patch } as NeedsQuestion;
    for (const [k, v] of Object.entries(patch)) if (v === undefined) delete (next as Record<string, unknown>)[k];
    onChange(next);
  };
  const type = TYPE_LABEL[q.type] ?? [q.type, q.type];
  const isInfo = q.type === "info";
  return (
    <li className={`nf-q${q.hidden ? " is-hidden" : ""}${issues.length ? " is-invalid" : ""}`}>
      <div className="nf-q__head">
        <button type="button" className="nf-q__toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {q.code ? <span className="nf-q__code">{q.code}</span> : null}
          <span className="nf-q__label">{q.label}</span>
          <span className="nf-chip">{t(type[0], type[1])}</span>
          {q.required ? <span className="nf-chip nf-chip--req">{t("إلزامي", "Required")}</span> : null}
          {q.show_if ? <span className="nf-chip">{t("مشروط", "Conditional")}</span> : null}
          {q.hidden ? <span className="nf-chip">{t("مخفي", "Hidden")}</span> : null}
        </button>
        {readOnly ? null : (
          <span className="nf-tools">
            {isInfo ? null : (
              <IconButton icon="star" label={q.required ? t("اجعله اختياريًا", "Make optional") : t("اجعله إلزاميًا", "Make required")} onClick={() => set({ required: !q.required || undefined })} />
            )}
            <IconButton icon={q.hidden ? "eye" : "eyeOff"} label={q.hidden ? t("إظهار", "Show") : t("إخفاء", "Hide")} onClick={() => set({ hidden: !q.hidden || undefined })} />
            <IconButton icon="up" label={t("لأعلى", "Move up")} onClick={() => onMove(-1)} disabled={first} />
            <IconButton icon="down" label={t("لأسفل", "Move down")} onClick={() => onMove(1)} disabled={last} />
            {isCustom(q.id) ? <IconButton icon="trash" label={t("حذف", "Delete")} onClick={onDelete} /> : null}
          </span>
        )}
      </div>
      {issues.length ? <ul className="nf-q__issues">{issues.map((l, k) => <li key={k}>{l.message}</li>)}</ul> : null}

      {open ? (
        <div className="nf-q__body">
          <TextInput id={`${q.id}-label`} label={isInfo ? t("العنوان", "Title") : t("نص السؤال", "Question")} value={q.label} onChange={(v) => set({ label: v })} readOnly={readOnly} multiline />
          {isInfo ? (
            typeof q.body === "string" ? (
              <TextInput id={`${q.id}-body`} label={t("النص", "Body")} value={q.body} onChange={(v) => set({ body: v })} readOnly={readOnly} multiline rows={4} />
            ) : (
              <p className="b2b-muted nf-note">{t("جدول المستويات يُعدّل من القالب في الكود.", "The levels table is edited in code.")}</p>
            )
          ) : (
            <TextInput id={`${q.id}-hint`} label={t("تلميح (اختياري)", "Hint (optional)")} value={q.hint ?? ""} onChange={(v) => set({ hint: v || undefined })} readOnly={readOnly} />
          )}
          {q.type === "scale" ? (
            <div className="nf-grid">
              <TextInput id={`${q.id}-min`} label={t("وصف 1", "Label for 1")} value={String(q.min_label ?? "")} onChange={(v) => set({ min_label: v || undefined })} readOnly={readOnly} />
              <TextInput id={`${q.id}-max`} label={t("وصف 5", "Label for 5")} value={String(q.max_label ?? "")} onChange={(v) => set({ max_label: v || undefined })} readOnly={readOnly} />
            </div>
          ) : null}
          {CHOICE.has(q.type) ? <OptionsEditor q={q} set={set} readOnly={readOnly} /> : null}
          {ROWS.has(q.type) ? <RowsEditor q={q} set={set} readOnly={readOnly} /> : null}
          {q.type === "importance_matrix" ? (
            <NumberInput id={`${q.id}-cap`} label={t("الحد الأقصى لـ«أساسي» (0 = بلا حد)", "Max «essential» (0 = no limit)")} value={Number(q.max_essential ?? 0)} min={0} max={q.rows?.length ?? 40} onChange={(v) => set({ max_essential: v || undefined })} readOnly={readOnly} />
          ) : null}
          {q.type === "rank" ? (
            <NumberInput id={`${q.id}-pick`} label={t("عدد البنود المرتّبة", "How many to rank")} value={Number(q.pick ?? 3)} min={1} max={q.rows?.length ?? 1} onChange={(v) => set({ pick: v })} readOnly={readOnly} />
          ) : null}
          {isInfo ? null : <ShowIf q={q} conditions={conditions} set={set} readOnly={readOnly} />}
          <p className="b2b-muted nf-note b2b-mono" dir="ltr">id: {q.id}</p>
        </div>
      ) : null}
    </li>
  );
}

function OptionsEditor({ q, set, readOnly }: { q: NeedsQuestion; set: (p: Partial<NeedsQuestion>) => void; readOnly: boolean }) {
  const t = useT();
  const options = q.options ?? [];
  const put = (next: NeedsOption[]) => set({ options: next });
  return (
    <fieldset className="nf-list">
      <legend className="ma-label">{t("الخيارات", "Options")}</legend>
      {options.map((o, k) => (
        <div key={o.value} className="nf-list__row">
          <input className="ma-input es-input" aria-label={t("نص الخيار", "Option text")} value={o.label} readOnly={readOnly} onChange={(e) => put(options.map((x, j) => (j === k ? { ...x, label: e.target.value } : x)))} />
          {readOnly ? null : (
            <>
              <IconButton icon="up" label={t("لأعلى", "Move up")} onClick={() => put(move(options, k, -1))} disabled={k === 0} />
              <IconButton icon="x" label={t("حذف الخيار", "Remove option")} onClick={() => put(options.filter((_, j) => j !== k))} disabled={options.length <= 1} />
            </>
          )}
        </div>
      ))}
      {readOnly ? null : (
        <div className="nf-list__foot">
          <Button kind="ghost" sm icon="plus" label={t("إضافة خيار", "Add option")} onClick={() => put([...options, { value: newId("o"), label: t("خيار جديد", "New option") }])} />
          <label className="nf-check">
            <input type="checkbox" checked={Boolean(q.other)} onChange={(e) => set({ other: e.target.checked || undefined })} />
            {t("خيار «أخرى» مع نص", "«Other» with text")}
          </label>
        </div>
      )}
    </fieldset>
  );
}

function RowsEditor({ q, set, readOnly }: { q: NeedsQuestion; set: (p: Partial<NeedsQuestion>) => void; readOnly: boolean }) {
  const t = useT();
  const rows = q.rows ?? [];
  const put = (next: NeedsRow[]) => set({ rows: next });
  return (
    <fieldset className="nf-list">
      <legend className="ma-label">{t("البنود", "Rows")}</legend>
      {rows.map((r, k) => (
        <div key={r.id} className="nf-list__row">
          {r.group ? <span className="nf-chip">{r.group}</span> : null}
          <input className="ma-input es-input" aria-label={t("نص البند", "Row text")} value={r.label} readOnly={readOnly} onChange={(e) => put(rows.map((x, j) => (j === k ? { ...x, label: e.target.value } : x)))} />
          {q.type === "importance_matrix" && !readOnly ? (
            <IconButton icon="star" label={r.mastery ? t("إزالة شارة «متاحة في ماستري»", "Remove the Mastery badge") : t("شارة «متاحة في ماستري»", "Mastery badge")} onClick={() => put(rows.map((x, j) => (j === k ? { ...x, mastery: !x.mastery || undefined } : x)))} />
          ) : null}
          {readOnly ? null : <IconButton icon="up" label={t("لأعلى", "Move up")} onClick={() => put(move(rows, k, -1))} disabled={k === 0} />}
        </div>
      ))}
    </fieldset>
  );
}

function ShowIf({ q, conditions, set, readOnly }: { q: NeedsQuestion; conditions: NeedsQuestion[]; set: (p: Partial<NeedsQuestion>) => void; readOnly: boolean }) {
  const t = useT();
  const cond = q.show_if ?? null;
  const source = conditions.find((c) => c.id === cond?.q);
  return (
    <fieldset className="nf-list">
      <legend className="ma-label">{t("شرط الظهور", "Show when")}</legend>
      <select
        className="ma-input es-input"
        value={cond?.q ?? ""}
        disabled={readOnly}
        onChange={(e) => set({ show_if: e.target.value ? { q: e.target.value, in: [] } : undefined })}
      >
        <option value="">{t("يظهر دائمًا", "Always shown")}</option>
        {conditions.map((c) => (
          <option key={c.id} value={c.id}>
            {c.code ? `${c.code} ` : ""}
            {c.label.slice(0, 60)}
          </option>
        ))}
      </select>
      {cond && source ? (
        <div className="nf-chips">
          {(source.options ?? []).map((o) => {
            const on = cond.in.includes(o.value);
            return (
              <label key={o.value} className={`nf-check${on ? " is-on" : ""}`}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={readOnly}
                  onChange={() => set({ show_if: { q: cond.q, in: on ? cond.in.filter((v) => v !== o.value) : [...cond.in, o.value] } })}
                />
                {o.label}
              </label>
            );
          })}
        </div>
      ) : null}
    </fieldset>
  );
}

function AddQuestion({ onAdd }: { onAdd: (q: NeedsQuestion) => void }) {
  const t = useT();
  const [type, setType] = useState<(typeof NEW_TYPES)[number]>("text");
  return (
    <div className="nf-add">
      <select className="ma-input es-input" aria-label={t("نوع السؤال", "Question type")} value={type} onChange={(e) => setType(e.target.value as (typeof NEW_TYPES)[number])}>
        {NEW_TYPES.map((k) => <option key={k} value={k}>{t(TYPE_LABEL[k][0], TYPE_LABEL[k][1])}</option>)}
      </select>
      <Button
        kind="ghost"
        sm
        icon="plus"
        label={t("إضافة سؤال", "Add question")}
        onClick={() => {
          const q: NeedsQuestion = { id: newId("c"), type, label: t("سؤال جديد", "New question"), required: true };
          if (CHOICE.has(type)) q.options = [{ value: newId("o"), label: t("الخيار الأول", "First option") }, { value: newId("o"), label: t("الخيار الثاني", "Second option") }];
          onAdd(q);
        }}
      />
    </div>
  );
}

function TextInput({ id, label, value, onChange, readOnly, multiline, rows = 2 }: { id: string; label: string; value: string; onChange: (v: string) => void; readOnly?: boolean; multiline?: boolean; rows?: number }) {
  return (
    <div className="ma-field es-field">
      <label className="ma-label" htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea id={id} className="ma-input es-input es-textarea" rows={rows} value={value} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} className="ma-input es-input" value={value} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

function NumberInput({ id, label, value, min, max, onChange, readOnly }: { id: string; label: string; value: number; min: number; max: number; onChange: (v: number) => void; readOnly?: boolean }) {
  return (
    <div className="ma-field es-field">
      <label className="ma-label" htmlFor={id}>{label}</label>
      <input id={id} type="number" className="ma-input es-input es-input--num" min={min} max={max} value={value} readOnly={readOnly} onChange={(e) => onChange(Math.max(min, Math.min(max, Math.round(Number(e.target.value) || min))))} />
    </div>
  );
}
