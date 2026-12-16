import { Link } from "react-router-dom";

import { Field } from "@/components/ui/kit";
import { StepPanel, YesNo } from "@/features/flows/inspector";
import { EMAIL_NAMES } from "@/features/flows/email-names";
import { CHECK_LABEL, MOVE_LABEL, UNIT_LABEL } from "@/features/flows/model";
import { MESSAGE_NAMES, variableName } from "@/features/whatsapp/labels";
import { tagText } from "@/features/crm/tags";
import type { FlowNode, Issue } from "@/lib/api/flows";
import type { JourneyCatalog, JourneySummary } from "@/lib/api/journeys";
import { useLang, useT } from "@/lib/i18n";

type Props = {
  node: FlowNode;
  journey: JourneySummary;
  catalog: JourneyCatalog | undefined;
  issues: Issue[];
  readOnly: boolean;
  onChange: (props: Record<string, unknown>) => void;
  onDelete: () => void;
};

/** Settings of one journey step. The server checks every value again on save and publish. */
export function JourneyInspector({ node, journey, catalog, issues, readOnly, onChange, onDelete }: Props) {
  const t = useT();
  const lang = useLang();
  const p = node.props;
  const set = (patch: Record<string, unknown>) => onChange({ ...p, ...patch });
  const id = (name: string) => `jr-${node.id}-${name}`;
  const choose: [string, string] = ["", t("— اختر —", "— choose —")];
  const number = (v: string) => (v === "" ? "" : Number(v));
  const named = (names: Record<string, { ar: string; en: string }>, key: string) => (names[key] ? `${names[key][lang]} (${key})` : key);
  const units = (catalog?.units ?? ["minutes", "hours", "days"]).map((u): [string, string] => [u, UNIT_LABEL[u]?.[lang] ?? u]);
  const variables = t("يمكنك كتابة {company} لاسم الشركة", "You can write {company} for the company name") + (journey.has_meeting ? t("، و{meeting} للموعد.", " and {meeting} for the meeting time.") : ".");

  const duration = (
    <div className="fl-row">
      <Field id={id("amount")} type="number" label={t("المدة", "Amount")} value={p.amount === "" ? "" : Number(p.amount ?? 1)} min={1} onChange={(v) => set({ amount: number(v) })} />
      <Field id={id("unit")} label={t("الوحدة", "Unit")} value={String(p.unit ?? "hours")} options={units} onChange={(v) => set({ unit: v })} />
    </div>
  );

  let body: React.ReactNode = null;
  let edit: React.ReactNode = null;
  switch (node.type) {
    case "trigger":
      body = (
        <>
          <p><strong>{t("تبدأ", "Starts")}:</strong> {journey.starts[lang]}</p>
          <p>{journey.stops[lang]}</p>
          {journey.once_tag ? <p className="b2b-muted">{t("يُضاف الوسم تلقائيًا", "Tag added automatically")}: {tagText(journey.once_tag, lang)}</p> : null}
          <p className="b2b-muted">{t("البداية والتوقف ثابتان لحماية العميل.", "The start and the stops are fixed, to protect the customer.")}</p>
        </>
      );
      break;
    case "send_email": {
      const key = String(p.template_key ?? "");
      const emails = catalog?.emails ?? [];
      const known = emails.some((e) => e.key === key);
      body = (
        <Field
          id={id("email")}
          label={t("البريد", "Email")}
          value={key}
          options={[choose, ...(key && !known ? [[key, key] as [string, string]] : []), ...emails.map((e): [string, string] => [e.key, named(EMAIL_NAMES, e.key)])]}
          onChange={(v) => set({ template_key: v })}
        />
      );
      if (key) edit = <Link className="fl-link" to={`/emails/${key}`}>{t("عدّل نص البريد", "Edit this email's text")}</Link>;
      break;
    }
    case "whatsapp": {
      const key = String(p.template ?? "");
      const message = catalog?.whatsapp.find((w) => w.key === key);
      const text = message?.text?.replace(/\{\{(\d+)\}\}/g, (raw, n) => {
        const name = message.params[Number(n) - 1];
        return name ? `[${variableName(name, lang)}]` : raw;
      });
      body = (
        <>
          <Field
            id={id("wa")}
            label={t("الرسالة", "Message")}
            value={key}
            options={[choose, ...(catalog?.whatsapp ?? []).map((w): [string, string] => [w.key, named(MESSAGE_NAMES, w.key)])]}
            hint={t("تُرسل فقط إن اعتمدتها Meta. رسائل المتابعة: واحدة يوميًا لكل عميل.", "Sent only once Meta approves it. Follow-ups: one a day per customer.")}
            onChange={(v) => set({ template: v })}
          />
          {text ? <p className="jr-text" dir="auto">{text}</p> : null}
        </>
      );
      if (key) edit = <Link className="fl-link" to={`/whatsapp?message=${encodeURIComponent(key)}`}>{t("عدّل نص الرسالة", "Edit this message's text")}</Link>;
      break;
    }
    case "add_tag":
      body = <Field id={id("tag")} label={t("الوسم", "Tag")} value={String(p.tag ?? "")} options={[choose, ...(catalog?.tags ?? []).map((v): [string, string] => [v, `${tagText(v, lang, false)} (${v})`])]} onChange={(v) => set({ tag: v })} />;
      break;
    case "task":
      body = (
        <>
          <Field id={id("title")} label={t("عنوان المهمة", "Task title")} value={String(p.title ?? "")} maxLength={200} hint={variables} onChange={(v) => set({ title: v })} />
          <Field id={id("desc")} type="textarea" rows={4} label={t("الوصف (اختياري)", "Description (optional)")} value={String(p.description ?? "")} maxLength={1000} onChange={(v) => set({ description: v })} />
          <div className="fl-row">
            <Field id={id("to")} label={t("لمن", "For")} value={String(p.to ?? "rep")} options={[["rep", t("مندوب العميل", "The customer's rep")], ["manager", t("مدير المبيعات", "The sales manager")]]} onChange={(v) => set({ to: v })} />
            <Field id={id("due")} type="number" label={t("المهلة (ساعات عمل)", "Due in (working hours)")} value={p.due_hours === "" ? "" : Number(p.due_hours ?? 4)} min={1} max={720} onChange={(v) => set({ due_hours: number(v) })} />
          </div>
        </>
      );
      break;
    case "comment":
      body = <Field id={id("text")} type="textarea" rows={5} label={t("نص الملاحظة", "Note text")} value={String(p.text ?? "")} maxLength={1000} hint={variables} onChange={(v) => set({ text: v })} />;
      break;
    case "move_status":
      body = <Field id={id("move")} label={t("انقل العميل إلى", "Move the lead to")} value={String(p.to ?? "")} options={[choose, ...journey.moves.map((m): [string, string] => [m, MOVE_LABEL[m]?.[lang] ?? m])]} hint={t("تبدأ رحلة الحالة الجديدة وتنتهي هذه.", "The new status starts its own run and this one ends.")} onChange={(v) => set({ to: v })} />;
      break;
    case "start_nurture":
      body = <Field id={id("delay")} type="number" label={t("تبدأ بعد (أيام)", "Starts after (days)")} value={p.delay_days === "" ? "" : Number(p.delay_days ?? 0)} min={0} max={90} onChange={(v) => set({ delay_days: number(v) })} />;
      break;
    case "wait":
      body = (
        <>
          {duration}
          <YesNo label={t("انقل الموعد إلى أوقات العمل (السعودية)", "Move into business hours (KSA)")} value={p.business_hours !== false} onChange={(v) => set({ business_hours: v })} />
        </>
      );
      break;
    case "wait_meeting":
      body = (
        <>
          {duration}
          <Field id={id("when")} label={t("متى", "When")} value={String(p.when ?? "before")} options={[["before", t("قبل الموعد", "Before the meeting")], ["after", t("بعد انتهاء الموعد", "After the meeting ends")]]} onChange={(v) => set({ when: v })} />
          <p className="b2b-muted">{t("إن فات الوقت (حجز قريب) يخرج العميل من «فات الوقت».", "When that time is already past (a late booking), the customer leaves by “Too late”.")}</p>
        </>
      );
      break;
    case "condition": {
      const check = String(p.check ?? "has_tag");
      body = (
        <>
          <Field id={id("check")} label={t("الشرط", "Check")} value={check} options={journey.checks.map((c): [string, string] => [c, CHECK_LABEL[c]?.[lang] ?? c])} onChange={(v) => onChange(v === "no_answer_level" ? { check: v, value: 1 } : v === "has_tag" ? { check: v, value: "" } : { check: v })} />
          {check === "has_tag" ? <Field id={id("ctag")} label={t("الوسم", "Tag")} value={String(p.value ?? "")} options={[choose, ...(catalog?.check_tags ?? []).map((v): [string, string] => [v, `${tagText(v, lang, false)} (${v})`])]} onChange={(v) => set({ value: v })} /> : null}
          {check === "no_answer_level" ? <Field id={id("level")} label={t("المحاولة", "Attempt")} value={String(p.value ?? 1)} options={[["1", "1"], ["2", "2"], ["3", "3"]]} onChange={(v) => set({ value: Number(v) })} /> : null}
        </>
      );
      break;
    }
    case "split":
      body = <Field id={id("split")} type="number" label={t("نسبة الفرع A ٪", "Branch A share %")} value={p.percent_a === "" ? "" : Number(p.percent_a ?? 50)} min={1} max={99} hint={t("كل عميل يأخذ الفرع نفسه دائمًا.", "Each customer always takes the same branch.")} onChange={(v) => set({ percent_a: number(v) })} />;
      break;
    case "exit":
      body = <p className="b2b-muted">{t("تنتهي الرحلة هنا.", "The journey ends here.")}</p>;
      break;
  }

  return (
    <StepPanel node={node} issues={issues} readOnly={readOnly} onDelete={onDelete} after={edit ? <p className="jr-edit">{edit}</p> : null}>
      {body}
    </StepPanel>
  );
}
