import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button, Field } from "@/components/ui/kit";
import { crm, crmKeys } from "@/lib/api/crm";
import type { FlowCatalog, FlowNode, Issue } from "@/lib/api/flows";
import { useLang, useT } from "@/lib/i18n";
import { Seg } from "@/features/crm/ui";
import { CHECK_LABEL, EVENT_LABEL, KIND_LABEL, ON_LABEL, UNIT_LABEL, emailLabel, issueText, type Text } from "@/features/flows/model";

type Props = {
  node: FlowNode;
  catalog: FlowCatalog | undefined;
  issues: Issue[];
  readOnly: boolean;
  onChange: (props: Record<string, unknown>) => void;
  onDelete: () => void;
};

const opt = (lang: "ar" | "en", value: string, label?: Text): [string, string] => [value, label ? label[lang] : value];

/** Properties of the selected step. Every value is checked again by the server on save and publish. */
export function Inspector({ node, catalog, issues, readOnly, onChange, onDelete }: Props) {
  const t = useT();
  const lang = useLang();
  const p = node.props;
  const set = (patch: Record<string, unknown>) => {
    const next = { ...p, ...patch };
    for (const [k, v] of Object.entries(patch)) if (v === "" || v === undefined || v === null) delete next[k];
    onChange(next);
  };
  const id = (name: string) => `fl-${node.id}-${name}`;
  const needsStages = node.type === "crm_move" || p.on === "stage";
  const stageRows = useQuery({ queryKey: crmKeys.stages, queryFn: crm.stages, enabled: needsStages, staleTime: 60_000 });
  const stageOptions: [string, string][] = [
    ["", t("— اختر —", "— choose —")],
    ...(stageRows.data ?? [])
      .slice()
      .sort((a, b) => a.entity_type.localeCompare(b.entity_type) || a.category_id - b.category_id || a.sort_order - b.sort_order)
      .map((r): [string, string] => [
        `${r.entity_type}:${r.bitrix_stage_id}`,
        `${r.entity_type === "lead" ? t("عميل", "Lead") : t("صفقة", "Deal")}${r.category_id ? ` C${r.category_id}` : ""} · ${r.name ?? r.bitrix_stage_id}`,
      ]),
  ];
  const stagePicker = (name: string, title: string, hint?: string) => (
    <Field id={id(name)} label={title} value={String(p[name] ?? "")} options={stageOptions} hint={hint} onChange={(v) => set({ [name]: v })} />
  );

  const yesNo = (name: string, value: boolean, title: string) => <YesNo label={title} value={value} onChange={(v) => set({ [name]: v })} />;

  const onValue = (allowed: string[]) => {
    const on = String(p.on ?? allowed[0]);
    return (
      <>
        <Field
          id={id("on")}
          label={t("ماذا يحدث", "What happens")}
          value={on}
          options={allowed.map((o) => opt(lang, o, ON_LABEL[o]))}
          onChange={(v) => set({ on: v, value: v === "event" ? "lead_created" : v === "signal" ? "visited_pricing" : v === "intent" ? 50 : "" })}
        />
        {on === "stage" ? (
          stagePicker("value", t("المرحلة", "Stage"), t("يبدأ عندما يدخل العميل أو الصفقة هذه المرحلة (يحتاج بريدًا).", "Starts when a lead or deal enters this stage (needs an email)."))
        ) : on === "event" ? (
          <Field id={id("value")} label={t("الحدث", "Event")} value={String(p.value ?? "")} options={(catalog?.events ?? []).map((e) => opt(lang, e, EVENT_LABEL[e]))} onChange={(v) => set({ value: v })} />
        ) : on === "signal" ? (
          <Field id={id("value")} label={t("الإشارة", "Signal")} value={String(p.value ?? "")} options={(catalog?.signals ?? []).map((s) => opt(lang, s))} onChange={(v) => set({ value: v })} />
        ) : on === "intent" ? (
          <Field id={id("value")} type="number" label={t("الدرجة", "Score")} value={Number(p.value ?? 50)} min={1} max={500} onChange={(v) => set({ value: v === "" ? "" : Number(v) })} />
        ) : (
          <Field id={id("value")} label={t("الوسم", "Tag")} value={String(p.value ?? "")} placeholder="pain:followup" dir="ltr" onChange={(v) => set({ value: v.trim() })} />
        )}
      </>
    );
  };

  let body: React.ReactNode = null;
  switch (node.type) {
    case "trigger":
      body = (
        <>
          {onValue(catalog?.trigger_on ?? ["event", "tag_added", "signal", "intent"])}
          <TagList id={id("require")} label={t("يدخل فقط من لديه هذه الوسوم", "Only contacts with these tags")} value={p.require_tags} onChange={(v) => set({ require_tags: v })} />
          <TagList id={id("exclude")} label={t("ولا يدخل من لديه", "Never contacts with")} value={p.exclude_tags} onChange={(v) => set({ exclude_tags: v })} />
          {yesNo("require_lead", Boolean(p.require_lead), t("للعملاء المحتملين في CRM فقط", "CRM leads only"))}
          <TagList id={id("exit")} label={t("ينتهي التشغيل عند ظهور وسم", "End the run when a tag appears")} value={p.exit_tags} onChange={(v) => set({ exit_tags: v })} />
          <Field id={id("exit-intent")} type="number" label={t("أو عند بلوغ درجة اهتمام", "Or at intent score")} value={p.exit_intent === undefined || p.exit_intent === null ? "" : Number(p.exit_intent)} min={1} max={500} onChange={(v) => set({ exit_intent: v === "" ? null : Number(v) })} />
          <Field
            id={id("reentry")}
            label={t("تكرار الدخول", "Re-entry")}
            value={String(p.reentry ?? "once")}
            options={[
              ["once", t("مرة واحدة لكل جهة اتصال", "Once per contact")],
              ["monthly", t("مرة كل شهر", "Once a month")],
            ]}
            onChange={(v) => set({ reentry: v })}
          />
        </>
      );
      break;
    case "send_email":
      body = (
        <>
          <Field
            id={id("template")}
            label={t("البريد", "Email")}
            value={String(p.template_key ?? "")}
            options={[["", t("— اختر —", "— choose —")], ...(catalog?.emails ?? []).map((e): [string, string] => [e.key, emailLabel(catalog, e.key)])]}
            hint={t("بريد منشور في الاستوديو أو نص تسويقي جاهز.", "A published studio email or ready marketing copy.")}
            onChange={(v) => set({ template_key: v })}
          />
          <Field id={id("branch")} label={t("مجموعة النسخ (اختياري)", "Variant group (optional)")} value={String(p.branch ?? "")} placeholder="pain" dir="ltr" hint={t("يجرب {key}_{value} لوسم المجموعة أولًا.", "Tries {key}_{value} for the contact's tag in this group first.")} onChange={(v) => set({ branch: v.trim() })} />
          {yesNo("capped", p.capped !== false, t("ضمن حد بريد تسويقي واحد يوميًا", "Counts against one marketing email a day"))}
        </>
      );
      break;
    case "rep_task":
      body = (
        <Field
          id={id("signal")}
          label={t("المهمة", "Task")}
          value={String(p.signal ?? "")}
          options={[["", t("— اختر —", "— choose —")], ...(catalog?.rep_tasks ?? []).map((r): [string, string] => [r.key, `${r.key} — ${r.title}`])]}
          onChange={(v) => set({ signal: v })}
        />
      );
      break;
    case "add_tag":
      body = (
        <Field
          id={id("tag")}
          label={t("الوسم", "Tag")}
          value={String(p.tag ?? "")}
          placeholder="interest:webinar"
          dir="ltr"
          hint={t(`لا يمكن كتابة المجموعات المحجوزة: ${(catalog?.reserved_tag_prefixes ?? []).join(" ")}`, `Reserved groups cannot be written: ${(catalog?.reserved_tag_prefixes ?? []).join(" ")}`)}
          onChange={(v) => set({ tag: v.trim() })}
        />
      );
      break;
    case "comment":
      body = <Field id={id("text")} type="textarea" rows={5} label={t("نص الملاحظة", "Note text")} value={String(p.text ?? "")} maxLength={1000} onChange={(v) => set({ text: v })} />;
      break;
    case "whatsapp":
      body = (
        <Field
          id={id("wa")}
          label={t("القالب", "Template")}
          value={String(p.template ?? "")}
          options={[["", t("— اختر —", "— choose —")], ...(catalog?.whatsapp ?? []).map((w): [string, string] => [w.key, `${w.key} (${w.category})`])]}
          hint={t("يُرسل فقط إن كان القالب معتمدًا ولدى العميل رقم.", "Sent only when the template is approved and the contact has a phone.")}
          onChange={(v) => set({ template: v })}
        />
      );
      break;
    case "crm_move":
      body = stagePicker("stage", t("انقل إلى", "Move to"), t("مرحلة من نفس النوع والمسار؛ تتفاعل الرحلة كما لو نقله المندوب.", "A stage of the same kind and pipeline; the journey reacts as when a rep moves it."));
      break;
    case "crm_update":
      body = <CrmFields id={id("fields")} value={p.fields} allowed={catalog?.crm_update_fields ?? ["title", "comments", "assignee_id", "source_description", "amount"]} onChange={(fields) => set({ fields })} />;
      break;
    case "wait":
      body = (
        <>
          <div className="fl-row">
            <Field id={id("amount")} type="number" label={t("المدة", "Amount")} value={Number(p.amount ?? 1)} min={1} onChange={(v) => set({ amount: v === "" ? "" : Number(v) })} />
            <Field id={id("unit")} label={t("الوحدة", "Unit")} value={String(p.unit ?? "days")} options={(catalog?.units ?? ["minutes", "hours", "days"]).map((u) => opt(lang, u, UNIT_LABEL[u]))} onChange={(v) => set({ unit: v })} />
          </div>
          {yesNo("business_hours", p.business_hours !== false, t("انقل الموعد إلى أوقات العمل (السعودية)", "Move into business hours (KSA)"))}
        </>
      );
      break;
    case "wait_event":
      body = (
        <>
          {onValue(catalog?.wait_on ?? ["event", "tag_added", "signal"])}
          <Field id={id("timeout")} type="number" label={t("المهلة بالأيام", "Timeout in days")} value={Number(p.timeout_days ?? 7)} min={1} max={catalog?.limits.event_timeout_days ?? 90} onChange={(v) => set({ timeout_days: v === "" ? "" : Number(v) })} />
        </>
      );
      break;
    case "condition":
      body = (
        <>
          <Field id={id("check")} label={t("الشرط", "Check")} value={String(p.check ?? "has_tag")} options={(catalog?.condition_checks ?? Object.keys(CHECK_LABEL)).map((c) => opt(lang, c, CHECK_LABEL[c]))} onChange={(v) => set({ check: v, value: v === "intent_at_least" ? 50 : v === "is_lead" ? "" : "" })} />
          {p.check === "intent_at_least" ? (
            <Field id={id("cvalue")} type="number" label={t("الدرجة", "Score")} value={Number(p.value ?? 50)} min={1} max={500} onChange={(v) => set({ value: v === "" ? "" : Number(v) })} />
          ) : p.check === "is_lead" ? null : (
            <Field id={id("cvalue")} label={t("الوسم", "Tag")} value={String(p.value ?? "")} placeholder="sector:retail" dir="ltr" onChange={(v) => set({ value: v.trim() })} />
          )}
        </>
      );
      break;
    case "split":
      body = <Field id={id("split")} type="number" label={t("نسبة الفرع A ٪", "Branch A share %")} value={Number(p.percent_a ?? 50)} min={1} max={99} hint={t("كل جهة اتصال تأخذ الفرع نفسه دائمًا.", "Each contact always takes the same branch.")} onChange={(v) => set({ percent_a: v === "" ? "" : Number(v) })} />;
      break;
    case "exit":
      body = <p className="b2b-muted">{p.then ? t(`ثم تبدأ الأتمتة المدمجة «${p.then}».`, `Then the built-in automation "${String(p.then)}" starts.`) : t("ينتهي تشغيل جهة الاتصال هنا.", "The contact's run ends here.")}</p>;
      break;
  }

  return <StepPanel node={node} issues={issues} readOnly={readOnly} onDelete={onDelete}>{body}</StepPanel>;
}

/** The frame every step's settings sit in: its name, its problems, and delete. */
export function StepPanel({ node, issues, readOnly, onDelete, after, children }: { node: FlowNode; issues: Issue[]; readOnly: boolean; onDelete: () => void; after?: React.ReactNode; children: React.ReactNode }) {
  const t = useT();
  const lang = useLang();
  const label = KIND_LABEL[node.type];
  return (
    <div className="fl-inspector">
      <div className="fl-inspector__head">
        <h3>{t(label.ar, label.en)}</h3>
        <span className="b2b-mono b2b-muted">{node.id}</span>
      </div>
      {issues.length ? (
        <ul className="fl-issues">
          {issues.map((i, n) => (
            <li key={`${i.code}:${n}`} data-level={i.level}>{issueText(i, lang)}</li>
          ))}
        </ul>
      ) : null}
      <fieldset disabled={readOnly} className="fl-fieldset">{children}</fieldset>
      {after}
      {!readOnly && node.type !== "trigger" ? (
        <Button kind="ghost" sm icon="trash" label={t("حذف الخطوة", "Delete step")} onClick={onDelete} />
      ) : null}
    </div>
  );
}

export function YesNo({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useT();
  return (
    <div className="ma-field">
      <span className="ma-label">{label}</span>
      <Seg
        label={label}
        value={value ? "yes" : "no"}
        onChange={(v) => onChange(v === "yes")}
        options={[
          { value: "yes", label: t("نعم", "Yes") },
          { value: "no", label: t("لا", "No") },
        ]}
      />
    </div>
  );
}

function TagList({ id, label, value, onChange }: { id: string; label: string; value: unknown; onChange: (v: string[] | null) => void }) {
  const initial = Array.isArray(value) ? (value as string[]).join(", ") : "";
  const [text, setText] = useState(initial);
  return (
    <Field
      id={id}
      label={label}
      value={text}
      dir="ltr"
      placeholder="group:value, group:value"
      onChange={(v) => {
        setText(v);
        const tags = v.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
        onChange(tags.length ? tags : null);
      }}
    />
  );
}

const FIELD_LABEL: Record<string, Text> = {
  title: { ar: "العنوان", en: "Title" },
  comments: { ar: "ملاحظات", en: "Comments" },
  assignee_id: { ar: "المسؤول (رقم المستخدم)", en: "Responsible (user id)" },
  source_description: { ar: "وصف المصدر", en: "Source description" },
  amount: { ar: "المبلغ (للصفقة)", en: "Amount (deals)" },
};

/** crm_update's {field: value} map: one row per field, only the backend's allowlist. */
function CrmFields({ id, value, allowed, onChange }: { id: string; value: unknown; allowed: string[]; onChange: (v: Record<string, string>) => void }) {
  const t = useT();
  const lang = useLang();
  const fields = (value && typeof value === "object" ? value : {}) as Record<string, string>;
  const rows = Object.entries(fields);
  const free = allowed.filter((f) => !(f in fields));
  const put = (next: [string, string][]) => onChange(Object.fromEntries(next));
  return (
    <div className="ma-field">
      <span className="ma-label">{t("الحقول", "Fields")}</span>
      {rows.map(([key, v], i) => (
        <div className="fl-row" key={key}>
          <Field
            id={`${id}-k${i}`}
            label={t("الحقل", "Field")}
            value={key}
            options={[key, ...free].map((f) => opt(lang, f, FIELD_LABEL[f]))}
            onChange={(k) => put(rows.map(([rk, rv]) => (rk === key ? [k, rv] : [rk, rv])))}
          />
          <Field id={`${id}-v${i}`} label={t("القيمة", "Value")} value={String(v ?? "")} maxLength={1000} onChange={(nv) => put(rows.map(([rk, rv]) => (rk === key ? [rk, nv] : [rk, rv])))} />
          <Button kind="ghost" sm icon="trash" label={t("حذف", "Remove")} onClick={() => put(rows.filter(([rk]) => rk !== key))} />
        </div>
      ))}
      {free.length ? <Button kind="soft" sm icon="plus" label={t("إضافة حقل", "Add field")} onClick={() => put([...rows, [free[0], ""]])} /> : null}
    </div>
  );
}
