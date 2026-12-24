import { useMemo, useState, type ReactNode } from "react";

import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Badge, IconButton } from "@/components/ui/kit";
import type { AssessmentDraft, AssessmentIssue, DraftLevel, DraftQuestion } from "@/lib/api/assessments";
import { useT } from "@/lib/i18n";
import {
  addLevel, CONTACT_FIELDS, LIMITS, linkLevels, LOCKED_FIELDS, move, newField, newId, newQuestion, placeOf, removeAxis, replaceAt, setAxis, setQuestions, waNumber, without,
  type PreviewScreen, type SectionId,
} from "./draft";
import { AddButton, EditorContext, IssueText, LabelsField, LinesField, NativeSelect, NumberField, RowTools, TextField } from "./fields";

type Edit = (draft: AssessmentDraft) => void;
type PartProps = { draft: AssessmentDraft; edit: Edit };
type ListProps = PartProps & { open: string | null; setOpen: (id: string | null) => void; onShow: (screen: PreviewScreen) => void };

const SECTIONS: { id: SectionId; ar: string; en: string; screen?: PreviewScreen["name"] }[] = [
  { id: "start", ar: "العنوان وشاشة البداية", en: "Title and start screen", screen: "intro" },
  { id: "axes", ar: "المحاور", en: "Axes" },
  { id: "questions", ar: "الأسئلة والدرجات", en: "Questions and points", screen: "question" },
  { id: "contact", ar: "نموذج البيانات", en: "Contact form", screen: "contact" },
  { id: "levels", ar: "المستويات والنتائج", en: "Levels and results", screen: "result" },
  { id: "cta", ar: "الخطوة التالية بعد النتيجة", en: "Next step after the result", screen: "result" },
  { id: "team", ar: "الرابط والفريق", en: "Link and team" },
];

type EditorProps = PartProps & {
  issues: AssessmentIssue[];
  readOnly: boolean;
  /** Edits are not saved yet. */
  pending: boolean;
  /** Shows a screen in the preview. */
  onShow: (screen: PreviewScreen) => void;
  /** The link and team settings: saved apart from the content. */
  team: ReactNode;
};

export function AssessmentEditor({ draft, edit, issues, readOnly, pending, onShow, team }: EditorProps) {
  const t = useT();
  const [section, setSection] = useState<SectionId | null>("start");
  /** The open question or level. */
  const [item, setItem] = useState<string | null>(null);
  const context = useMemo(() => ({ issues, readOnly, pending }), [issues, readOnly, pending]);

  const openSection = (id: SectionId, index?: number) => {
    setSection(id);
    const target = index === undefined ? undefined : id === "questions" ? draft.questions[index] : id === "levels" ? draft.levels[index] : undefined;
    setItem(target?.id ?? null);
    const screen = SECTIONS.find((s) => s.id === id)?.screen;
    if (screen) onShow({ name: screen, id: target?.id ?? (id === "questions" ? draft.questions[0]?.id : undefined) });
  };
  const first = issues[0] && placeOf(issues[0]);
  const list = { draft, edit, open: item, setOpen: setItem, onShow };
  const body: Record<SectionId, () => ReactNode> = {
    start: () => <Start draft={draft} edit={edit} />,
    axes: () => <Axes draft={draft} edit={edit} />,
    questions: () => <Questions {...list} />,
    contact: () => <Contact draft={draft} edit={edit} />,
    levels: () => <Levels {...list} />,
    cta: () => <Cta draft={draft} edit={edit} />,
    team: () => team,
  };

  return (
    <EditorContext value={context}>
      <div className="nf as-editor">
        {first ? (
          <p className="as-todo" role="status">
            {t(`بقي ${issues.length} لإكماله قبل النشر.`, `${issues.length} to finish before it can be published.`)}{" "}
            <button type="button" className="nf-link" onClick={() => openSection(first.section, first.index)}>{t("انتقل إلى أول واحد", "Go to the first")}</button>
          </p>
        ) : null}
        <ol className="nf-steps">
          {SECTIONS.map((s) => {
            const count = issues.filter((issue) => placeOf(issue).section === s.id).length;
            const isOpen = section === s.id;
            return (
              <li key={s.id} className="nf-step">
                <div className="nf-step__head">
                  <button type="button" className="nf-step__toggle" aria-expanded={isOpen} onClick={() => (isOpen ? setSection(null) : openSection(s.id))}>
                    <span className="nf-step__title">{t(s.ar, s.en)}</span>
                    {s.id === "questions" ? <span className="b2b-muted">{draft.questions.length}</span> : null}
                    {count ? <Badge def={{ label: { ar: `بقي ${count}`, en: `${count} left` }, tone: "warning" }} /> : null}
                  </button>
                </div>
                {isOpen ? <div className="nf-step__body">{body[s.id]()}</div> : null}
              </li>
            );
          })}
        </ol>
      </div>
    </EditorContext>
  );
}

function Start({ draft, edit }: PartProps) {
  const t = useT();
  const intro = (patch: Partial<AssessmentDraft["intro"]>) => edit({ ...draft, intro: { ...draft.intro, ...patch } });
  return (
    <>
      <TextField label={t("اسم التقييم", "Assessment name")} path="/title" value={draft.title} onChange={(title) => edit({ ...draft, title })} />
      <TextField label={t("وصف قصير", "Short description")} path="/summary" rows={2} value={draft.summary} onChange={(summary) => edit({ ...draft, summary })} hint={t("يظهر في صفحة كل التقييمات وفي نتائج البحث.", "Shown on the list of assessments and in search results.")} />
      <NumberField label={t("المدة بالدقائق", "Minutes")} path="/minutes" min={1} max={120} value={draft.minutes} onChange={(minutes) => edit({ ...draft, minutes })} />
      <TextField label={t("عنوان شاشة البداية", "Start screen heading")} path="/intro/title" value={draft.intro.title} onChange={(title) => intro({ title })} />
      <TextField label={t("النص تحت العنوان", "Text under the heading")} path="/intro/subtitle" rows={3} value={draft.intro.subtitle} onChange={(subtitle) => intro({ subtitle })} />
      <LinesField label={t("ماذا سيحصل عليه؟", "What people get")} path="/intro/benefits" values={draft.intro.benefits} onChange={(benefits) => intro({ benefits })} addLabel={t("إضافة فائدة", "Add a benefit")} max={LIMITS.items} />
      <TextField label={t("نص الزر", "Button")} path="/intro/button" value={draft.intro.button} onChange={(button) => intro({ button })} />
      <TextField label={t("سطر الثقة تحت الزر (اختياري)", "Line under the button (optional)")} path="/intro/trust" value={draft.intro.trust} onChange={(trust) => intro({ trust })} />
    </>
  );
}

function Axes({ draft, edit }: PartProps) {
  const t = useT();
  const { tie_break: tie, axes, questions } = draft;
  const asked = questions.find((q) => q.id === tie?.question);
  const setTie = (next: AssessmentDraft["tie_break"]) => {
    const { tie_break: _old, ...rest } = draft;
    edit(next ? { ...rest, tie_break: next } : rest);
  };
  return (
    <>
      <p className="b2b-muted nf-note">{t("كل محور له درجة في النتيجة، وتُحسب من الأسئلة المرتبطة به.", "Each axis has its own score in the result, made from its questions.")}</p>
      <LabelsField
        label={t("المحاور", "Axes")}
        path="/axes"
        rows={axes}
        onChange={(next) => edit({ ...draft, axes: next })}
        onRemove={(i) => edit(removeAxis(draft, i))}
        removeHint={(axis) => {
          const used = questions.filter((q) => q.axis === axis.id).length;
          return used ? t(`لا يُحذف: مرتبط بـ ${used} من الأسئلة`, `Can't delete: ${used} question(s) use it`) : undefined;
        }}
        onAdd={() => edit({ ...draft, axes: [...axes, { id: newId("axis", axes), label: "" }] })}
        addLabel={t("إضافة محور", "Add an axis")}
        max={LIMITS.axes}
      />
      <NativeSelect
        label={t("عند تساوي محورين، قدّم حسب إجابة السؤال (اختياري)", "When two axes tie, decide by the answer to (optional)")}
        value={tie?.question ?? ""}
        onChange={(question) => setTie(question ? { question, axes: {} } : undefined)}
        options={[{ value: "", label: t("بدون", "None") }, ...questions.map((q, i) => ({ value: q.id, label: `${i + 1}. ${q.label.slice(0, 70)}` }))]}
      />
      <IssueText path="/tie_break" />
      {tie && asked ? (
        <div className="as-tie">
          {asked.options.map((option) => (
            <NativeSelect
              key={option.id}
              label={option.label || "…"}
              value={tie.axes[option.id] ?? ""}
              onChange={(axis) => {
                const { [option.id]: _old, ...rest } = tie.axes;
                setTie({ ...tie, axes: axis ? { ...rest, [option.id]: axis } : rest });
              }}
              options={[{ value: "", label: t("لا يغيّر الترتيب", "No effect") }, ...axes.map((a) => ({ value: a.id, label: a.label || "…" }))]}
            />
          ))}
          <IssueText path="/tie_break/axes" />
        </div>
      ) : null}
    </>
  );
}

function Questions({ draft, edit, open, setOpen, onShow }: ListProps) {
  const t = useT();
  const { questions } = draft;
  const [removing, setRemoving] = useState<number | null>(null);
  const show = (id: string) => {
    setOpen(id);
    onShow({ name: "question", id });
  };
  const insert = (question: DraftQuestion, at: number) => {
    edit(setQuestions(draft, [...questions.slice(0, at), question, ...questions.slice(at)]));
    show(question.id);
  };
  return (
    <>
      <p className="b2b-muted nf-note">{t("رتّب الإجابات من الأضعف إلى الأقوى. الإجابة الأعلى نقاطًا هي الأفضل.", "Put answers from weakest to strongest. More points means a better answer.")}</p>
      <ol className="nf-qs">
        {questions.map((question, i) => (
          <Item
            key={question.id}
            path={`/questions/${i}`}
            number={i + 1}
            title={question.label}
            chip={question.axis === null ? t("بدون درجة", "Not scored") : draft.axes.find((a) => a.id === question.axis)?.label}
            open={open === question.id}
            onToggle={() => (open === question.id ? setOpen(null) : show(question.id))}
            tools={
              <RowTools
                index={i}
                count={questions.length}
                onMove={(d) => edit(setQuestions(draft, move(questions, i, d)))}
                onRemove={() => setRemoving(i)}
                removeHint={questions.length === 1 ? t("يجب أن يبقى سؤال واحد على الأقل", "At least one question must stay") : undefined}
              >
                <IconButton icon="copy" label={t("نسخ السؤال", "Duplicate")} disabled={questions.length >= LIMITS.questions} onClick={() => insert({ ...structuredClone(question), id: newId("q", questions) }, i + 1)} />
              </RowTools>
            }
          >
            <QuestionBody draft={draft} question={question} path={`/questions/${i}`} onChange={(next) => edit(setQuestions(draft, questions.map((q, k) => (k === i ? next : q))))} />
          </Item>
        ))}
      </ol>
      <AddButton label={t("إضافة سؤال", "Add a question")} disabled={questions.length >= LIMITS.questions} onClick={() => insert(newQuestion(draft), questions.length)} />
      <ConfirmModal
        open={removing !== null}
        onOpenChange={(next) => !next && setRemoving(null)}
        title={t("حذف السؤال؟", "Delete this question?")}
        message={<><bdi>«{questions[removing ?? 0]?.label || "…"}»</bdi> {t("سيُحذف من المسودة. الإجابات السابقة عنه تبقى محفوظة.", "will leave the draft. Earlier answers to it are kept.")}</>}
        onConfirm={() => {
          if (removing !== null) edit(setQuestions(draft, without(questions, removing)));
          setRemoving(null);
        }}
      />
    </>
  );
}

const NO_AXIS = "";

function QuestionBody({ draft, question, path, onChange }: { draft: AssessmentDraft; question: DraftQuestion; path: string; onChange: (question: DraftQuestion) => void }) {
  const t = useT();
  const { options } = question;
  const scored = question.axis !== null;
  const setOptions = (next: DraftQuestion["options"]) => onChange({ ...question, options: next });
  return (
    <>
      <TextField label={t("السؤال", "Question")} path={`${path}/label`} rows={2} value={question.label} onChange={(label) => onChange({ ...question, label })} />
      <NativeSelect
        label={t("المحور", "Axis")}
        value={question.axis ?? NO_AXIS}
        onChange={(axis) => onChange(setAxis(question, axis === NO_AXIS ? null : axis))}
        options={[...draft.axes.map((a) => ({ value: a.id, label: a.label || "…" })), { value: NO_AXIS, label: t("بدون درجة (للتصنيف فقط)", "Not scored (only for sorting)") }]}
      />
      <IssueText path={`${path}/axis`} />
      <fieldset className="nf-list">
        <legend className="ma-label">{scored ? t("الإجابات والنقاط", "Answers and points") : t("الإجابات", "Answers")}</legend>
        {options.map((option, k) => (
          <div key={option.id}>
            <div className="nf-list__row">
              <OptionInput label={`${t("إجابة", "Answer")} ${k + 1}`} value={option.label} onChange={(label) => setOptions(replaceAt(options, k, { label }))} />
              {scored ? <NumberField compact label={t("النقاط", "Points")} path={`${path}/options/${k}/points`} min={0} max={100} value={option.points} onChange={(points) => setOptions(replaceAt(options, k, { points }))} /> : null}
              <RowTools
                index={k}
                count={options.length}
                onMove={(d) => setOptions(move(options, k, d))}
                onRemove={() => setOptions(without(options, k))}
                removeHint={options.length <= 2 ? t("يجب أن تبقى إجابتان على الأقل", "At least two answers must stay") : undefined}
              />
            </div>
            <IssueText path={`${path}/options/${k}/label`} value={option.label} />
            {scored ? <IssueText path={`${path}/options/${k}/points`} /> : null}
          </div>
        ))}
        <IssueText path={`${path}/options`} />
        <AddButton
          label={t("إضافة إجابة", "Add an answer")}
          disabled={options.length >= LIMITS.options}
          onClick={() => setOptions([...options, { id: newId("o", options), label: "", ...(scored ? { points: Math.min(100, Math.max(0, ...options.map((o) => o.points ?? 0)) + 1) } : {}) }])}
        />
      </fieldset>
    </>
  );
}

function OptionInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <EditorContext.Consumer>
      {({ readOnly }) => <input className="ma-input es-input" dir="auto" aria-label={label} value={value} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />}
    </EditorContext.Consumer>
  );
}

/** A question or a level: a row that opens. */
function Item({ path, number, title, chip, open, onToggle, tools, children }: { path: string; number: number; title: string; chip?: string; open: boolean; onToggle: () => void; tools: ReactNode; children: ReactNode }) {
  const t = useT();
  return (
    <EditorContext.Consumer>
      {({ issues }) => {
        const count = issues.filter((issue) => issue.path === path || issue.path.startsWith(`${path}/`)).length;
        return (
          <li className="nf-q">
            <div className="nf-q__head">
              <button type="button" className="nf-q__toggle" aria-expanded={open} onClick={onToggle}>
                <span className="nf-q__code">{number}</span>
                <span className="nf-q__label"><bdi>{title || t("بدون نص بعد", "No text yet")}</bdi></span>
                {chip ? <span className="nf-chip"><bdi>{chip}</bdi></span> : null}
                {count ? <Badge def={{ label: { ar: `بقي ${count}`, en: `${count} left` }, tone: "warning" }} /> : null}
              </button>
              {tools}
            </div>
            {open ? <div className="nf-q__body">{children}</div> : null}
          </li>
        );
      }}
    </EditorContext.Consumer>
  );
}

function Contact({ draft, edit }: PartProps) {
  const t = useT();
  const { contact } = draft;
  const { fields } = contact;
  const set = (patch: Partial<AssessmentDraft["contact"]>) => edit({ ...draft, contact: { ...contact, ...patch } });
  const setField = (i: number, patch: Partial<(typeof fields)[number]>) => set({ fields: replaceAt(fields, i, patch) });
  const missing = CONTACT_FIELDS.filter((field) => !fields.some((f) => f.id === field.id));
  return (
    <>
      <TextField label={t("العنوان", "Heading")} path="/contact/title" value={contact.title} onChange={(title) => set({ title })} />
      <fieldset className="nf-list">
        <legend className="ma-label">{t("الحقول", "Fields")}</legend>
        {fields.map((field, i) => {
          const locked = LOCKED_FIELDS.includes(field.id);
          const known = CONTACT_FIELDS.find((f) => f.id === field.id);
          const name = known ? t(known.label, known.en) : field.id;
          return (
            <div key={field.id} className="as-field">
              <div className="nf-list__row">
                <OptionInput label={`${t("اسم الحقل", "Field label")}: ${name}`} value={field.label} onChange={(label) => setField(i, { label })} />
                <EditorContext.Consumer>
                  {({ readOnly }) => (
                    <label className="nf-check">
                      <input type="checkbox" checked={field.required} disabled={readOnly || locked} onChange={(e) => setField(i, { required: e.target.checked })} />
                      {t("إلزامي", "Required")}
                    </label>
                  )}
                </EditorContext.Consumer>
                <RowTools
                  index={i}
                  count={fields.length}
                  onMove={(d) => set({ fields: move(fields, i, d) })}
                  onRemove={() => set({ fields: without(fields, i) })}
                  removeHint={locked ? t("مطلوب دائمًا: لإرسال النتيجة ومعرفة العميل", "Always needed: to send the result and know the person") : undefined}
                />
              </div>
              <IssueText path={`/contact/fields/${i}/label`} value={field.label} />
              {field.id === "team_size" ? (
                <div className="as-nested">
                  <LabelsField
                    label={t("خيارات حجم الفريق", "Team size choices")}
                    path={`/contact/fields/${i}/options`}
                    rows={field.options ?? []}
                    onChange={(options) => setField(i, { options })}
                    onRemove={(k) => setField(i, { options: without(field.options ?? [], k) })}
                    removeHint={() => ((field.options?.length ?? 0) <= 2 ? t("يجب أن يبقى خياران على الأقل", "At least two choices must stay") : undefined)}
                    onAdd={() => setField(i, { options: [...(field.options ?? []), { id: newId("size", field.options ?? []), label: "" }] })}
                    addLabel={t("إضافة خيار", "Add a choice")}
                    max={LIMITS.options}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
        <IssueText path="/contact/fields" />
        <span className="as-missing">
          {missing.map((field) => <AddButton key={field.id} label={t(field.label, field.en)} onClick={() => set({ fields: [...fields, newField(field.id)] })} />)}
        </span>
      </fieldset>
      <TextField label={t("نص الزر", "Button")} path="/contact/button" value={contact.button} onChange={(button) => set({ button })} />
      <TextField label={t("سطر الخصوصية", "Privacy line")} path="/contact/privacy" rows={2} value={contact.privacy} onChange={(privacy) => set({ privacy })} hint={t("يجب أن يطابق ما نفعله بالبيانات فعلًا: تصل إلى فريق المبيعات و Bitrix.", "It must match what really happens: the details reach the sales team and Bitrix.")} />
    </>
  );
}

function Levels({ draft, edit, open, setOpen, onShow }: ListProps) {
  const t = useT();
  const { levels } = draft;
  const [removing, setRemoving] = useState<number | null>(null);
  const set = (next: DraftLevel[]) => edit({ ...draft, levels: linkLevels(next) });
  const show = (id: string) => {
    setOpen(id);
    onShow({ name: "result", id });
  };
  const last = levels.at(-1);
  return (
    <>
      <p className="b2b-muted nf-note">{t("من الأضعف إلى الأقوى. يبدأ كل مستوى بعد نهاية السابق مباشرة، وينتهي الأخير عند 100.", "From weakest to strongest. Each level starts right after the one before, and the last ends at 100.")}</p>
      <ol className="nf-qs">
        {levels.map((level, i) => {
          const path = `/levels/${i}`;
          const patch = (next: Partial<DraftLevel>) => set(replaceAt(levels, i, next));
          return (
            <Item
              key={level.id}
              path={path}
              number={i + 1}
              title={level.name}
              chip={`${level.min}–${level.max ?? "…"}`}
              open={open === level.id}
              onToggle={() => (open === level.id ? setOpen(null) : show(level.id))}
              tools={
                <EditorContext.Consumer>
                  {({ readOnly }) => readOnly ? null : (
                    <span className="nf-tools">
                      <IconButton icon="trash" label={levels.length === 1 ? t("يجب أن يبقى مستوى واحد على الأقل", "At least one level must stay") : t("حذف", "Delete")} disabled={levels.length === 1} onClick={() => setRemoving(i)} />
                    </span>
                  )}
                </EditorContext.Consumer>
              }
            >
              <TextField label={t("اسم المستوى", "Level name")} path={`${path}/name`} value={level.name} onChange={(name) => patch({ name })} />
              {i < levels.length - 1 ? (
                <NumberField label={t(`من ${level.min} إلى`, `From ${level.min} to`)} path={`${path}/min`} min={level.min} max={99} value={level.max} onChange={(max) => patch({ max })} />
              ) : (
                <>
                  <p className="b2b-muted nf-note">{t(`من ${level.min} إلى 100`, `From ${level.min} to 100`)}</p>
                  <IssueText path={`${path}/min`} />
                </>
              )}
              <TextField label={t("عنوان النتيجة", "Result heading")} path={`${path}/title`} value={level.title} onChange={(title) => patch({ title })} />
              <TextField label={t("شرح النتيجة", "Explanation")} path={`${path}/body`} rows={4} value={level.body} onChange={(body) => patch({ body })} />
              <LinesField label={t("خطوات هذا الأسبوع", "Steps for this week")} path={`${path}/steps`} values={level.steps} onChange={(steps) => patch({ steps })} addLabel={t("إضافة خطوة", "Add a step")} max={LIMITS.items} />
              <TextField label={t("الحل المقترح (اختياري)", "Suggested solution (optional)")} path={`${path}/solution`} rows={2} value={level.solution} onChange={(solution) => patch({ solution })} />
              <TextField label={t("رابط الحل (اختياري)", "Solution link (optional)")} path={`${path}/solution_url`} ltr placeholder="https://" value={level.solution_url ?? ""} onChange={(url) => patch({ solution_url: url.trim() })} />
            </Item>
          );
        })}
      </ol>
      <AddButton
        label={t("إضافة مستوى", "Add a level")}
        disabled={levels.length >= LIMITS.levels || (last?.min ?? 0) >= 100}
        onClick={() => {
          const next = addLevel(draft);
          edit({ ...draft, levels: next });
          show(next[next.length - 1].id);
        }}
      />
      <ConfirmModal
        open={removing !== null}
        onOpenChange={(next) => !next && setRemoving(null)}
        title={t("حذف المستوى؟", "Delete this level?")}
        message={t("تُحذف نصوصه من المسودة، ويغطي المستوى التالي درجاته. النتائج السابقة لا تتغير.", "Its texts leave the draft and the next level covers its scores. Earlier results don't change.")}
        onConfirm={() => {
          if (removing !== null) set(without(levels, removing));
          setRemoving(null);
        }}
      />
    </>
  );
}

function Cta({ draft, edit }: PartProps) {
  const t = useT();
  const { cta } = draft;
  const set = (patch: Partial<AssessmentDraft["cta"]>) => edit({ ...draft, cta: { ...cta, ...patch } });
  return (
    <>
      <TextField label={t("العنوان", "Heading")} path="/cta/title" value={cta.title} onChange={(title) => set({ title })} />
      <TextField label={t("النص", "Text")} path="/cta/body" rows={3} value={cta.body} onChange={(body) => set({ body })} />
      <TextField label={t("زر الحجز", "Booking button")} path="/cta/book_label" value={cta.book_label} onChange={(book_label) => set({ book_label })} />
      <TextField label={t("رابط الحجز", "Booking link")} path="/cta/book_url" ltr value={cta.book_url} onChange={(url) => set({ book_url: url.trim() })} hint={t("‎/#booking يفتح نموذج الحجز في الموقع.", "/#booking opens the site's booking form.")} />
      <TextField label={t("رقم واتساب (اختياري)", "WhatsApp number (optional)")} path="/cta/whatsapp_number" ltr placeholder="9665XXXXXXXX" value={cta.whatsapp_number ?? ""} onChange={(number) => set({ whatsapp_number: waNumber(number) })} hint={t("مع رمز الدولة. بدون رقم لا يظهر زر واتساب.", "With the country code. Without a number the WhatsApp button is hidden.")} />
      {cta.whatsapp_number ? (
        <>
          <TextField label={t("زر واتساب", "WhatsApp button")} path="/cta/whatsapp_label" value={cta.whatsapp_label} onChange={(whatsapp_label) => set({ whatsapp_label })} />
          <TextField label={t("نص الرسالة", "Message text")} path="/cta/whatsapp_text" rows={2} value={cta.whatsapp_text} onChange={(whatsapp_text) => set({ whatsapp_text })} hint={t("{score} تصبح درجة العميل.", "{score} becomes the person's score.")} />
        </>
      ) : null}
    </>
  );
}
