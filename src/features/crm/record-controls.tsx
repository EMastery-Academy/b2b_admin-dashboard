import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button, ErrorAlert, Field, FormActions, Loading } from "@/components/ui/kit";
import { Modal } from "@/components/ui/modal";
import { SelectField } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { crm, crmKeys, type BitrixRecord, type Json } from "@/lib/api/crm";
import { useT } from "@/lib/i18n";

type Entity = "lead" | "deal";

const TEXT_FIELDS: [keyof BitrixRecord, string, string][] = [
  ["title", "العنوان", "Title"],
  ["first_name", "الاسم الأول", "First name"],
  ["last_name", "اسم العائلة", "Last name"],
  ["company", "الشركة", "Company"],
  ["position", "المنصب", "Position"],
];

type Draft = Record<string, string>;

function draftOf(record: BitrixRecord | undefined): Draft {
  return {
    title: record?.title ?? "",
    first_name: record?.first_name ?? "",
    last_name: record?.last_name ?? "",
    company: record?.company ?? "",
    position: record?.position ?? "",
    phone: record?.phones?.[0] ?? "",
    email: record?.emails?.[0] ?? "",
    comments: record?.comments ?? "",
  };
}

/** Only what changed, in the backend's neutral names; phone/email replace the first value. */
function changes(before: Draft, after: Draft, record: BitrixRecord | undefined): Json {
  const out: Json = {};
  for (const [key] of TEXT_FIELDS) if (before[key] !== after[key]) out[key] = after[key] || null;
  if (before.comments !== after.comments) out.comments = after.comments || null;
  if (before.phone !== after.phone) out.phones = [after.phone, ...(record?.phones ?? []).slice(1)].filter(Boolean);
  if (before.email !== after.email) out.emails = [after.email, ...(record?.emails ?? []).slice(1)].filter(Boolean);
  return out;
}

/** Edit a Sales Academy lead/deal's details in Bitrix; the local row follows at once. */
export function EditDetailsModal({ entity, bitrixId, leadId, open, onOpenChange }: { entity: Entity; bitrixId: number; leadId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  const record = useQuery({ queryKey: crmKeys.bitrixRecord(entity, bitrixId), queryFn: () => crm.bitrixRecord(entity, bitrixId), enabled: open });
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={entity === "lead" ? t("تعديل بيانات العميل في Bitrix", "Edit the lead in Bitrix") : t("تعديل بيانات الصفقة في Bitrix", "Edit the deal in Bitrix")}
    >
      <ErrorAlert error={record.error} />
      {record.isLoading || !record.data ? (
        record.error ? null : <Loading />
      ) : (
        <EditForm key={record.dataUpdatedAt} entity={entity} bitrixId={bitrixId} leadId={leadId} record={record.data} onDone={() => onOpenChange(false)} />
      )}
    </Modal>
  );
}

function EditForm({ entity, bitrixId, leadId, record, onDone }: { entity: Entity; bitrixId: number; leadId: string; record: BitrixRecord; onDone: () => void }) {
  const t = useT();
  const client = useQueryClient();
  const initial = useMemo(() => draftOf(record), [record]);
  const [draft, setDraft] = useState<Draft>(initial);
  const diff = changes(initial, draft, record);
  const save = useMutation({
    mutationFn: () => crm.updateRecord(entity, bitrixId, diff),
    onSuccess: (r) => {
      toast.success(r.changed.length ? t(`حُفظ في Bitrix (${r.changed.length} حقل)`, `Saved in Bitrix (${r.changed.length} field(s))`) : t("لا تغيير", "No change"));
      onDone();
      void client.invalidateQueries({ queryKey: crmKeys.bitrixRecord(entity, bitrixId) });
      void client.invalidateQueries({ queryKey: crmKeys.lead(leadId) });
    },
  });
  const set = (key: string) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));

  return (
    <>
      <ErrorAlert error={save.error} />
      <div className="b2b-grid b2b-grid--2">
        {TEXT_FIELDS.map(([key, ar, en]) => (
          <Field key={key} id={`edit-${key}`} label={t(ar, en)} value={draft[key]} onChange={set(key)} />
        ))}
        <Field id="edit-phone" label={t("الهاتف", "Phone")} type="tel" value={draft.phone} onChange={set("phone")} dir="ltr" />
        <Field id="edit-email" label={t("البريد", "Email")} type="email" value={draft.email} onChange={set("email")} dir="ltr" />
        <div style={{ gridColumn: "1 / -1" }}>
          <Field id="edit-comments" label={t("ملاحظات", "Comments")} type="textarea" rows={3} value={draft.comments} onChange={set("comments")} />
        </div>
      </div>
      <FormActions>
        <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onDone} />
        <Button kind="primary" icon="check" label={t("حفظ", "Save")} disabled={!Object.keys(diff).length || save.isPending} onClick={() => save.mutate()} />
      </FormActions>
    </>
  );
}

const FIRST_OPEN = "__first_open__";

/** Lead → contact + deal in the chosen pipeline and stage, or move an existing deal to another pipeline. */
export function PipelineModal({ mode, bitrixId, leadId, open, onOpenChange }: { mode: "convert" | "move"; bitrixId: number; leadId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  const client = useQueryClient();
  const [picked, setPicked] = useState("");
  const [stage, setStage] = useState(FIRST_OPEN);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("SAR");
  const pipelines = useQuery({ queryKey: crmKeys.bitrixPipelines, queryFn: crm.bitrixPipelines, enabled: open, staleTime: 60_000 });
  const pipeline = picked || (pipelines.data ? (pipelines.data.sales_academy_pipeline ?? pipelines.data.pipelines[0]?.id ?? "0") : "");
  const stages = useQuery({ queryKey: crmKeys.bitrixStages("deal", pipeline), queryFn: () => crm.bitrixStages("deal", pipeline), enabled: open && Boolean(pipeline), staleTime: 60_000 });
  const setPipeline = (value: string) => {
    setPicked(value);
    setStage(FIRST_OPEN);
  };

  const refresh = () => {
    onOpenChange(false);
    window.setTimeout(() => {
      void client.invalidateQueries({ queryKey: crmKeys.lead(leadId) });
      void client.invalidateQueries({ queryKey: crmKeys.journey(leadId) });
    }, 1500);
  };
  const stageId = stage === FIRST_OPEN ? null : stage;
  const convert = useMutation({
    mutationFn: () => crm.convertLead(bitrixId, { pipeline, stage_id: stageId, amount: amount ? Number(amount) : null, currency: amount ? currency : null }),
    onSuccess: (r) => {
      toast.success(r.created ? t(`أُنشئت الصفقة D${r.deal_id} في Bitrix`, `Deal D${r.deal_id} created in Bitrix`) : t(`للعميل صفقة بالفعل: D${r.deal_id}`, `The lead already has deal D${r.deal_id}`));
      refresh();
    },
  });
  const move = useMutation({
    mutationFn: () => crm.moveDealPipeline(bitrixId, pipeline, stageId),
    onSuccess: (r) => {
      if (!r.changed) toast.info(t("الصفقة في هذا المسار والمرحلة بالفعل", "The deal is already there"));
      else if (r.leaves_sales_academy_scope) toast.warning(t("نُقلت، وخرجت من مسار أكاديمية المبيعات: تتوقف أتمتتها.", "Moved; it left the Sales Academy pipeline, so its automation stops."));
      else toast.success(t(`نُقلت إلى ${r.stage_id}`, `Moved to ${r.stage_id}`));
      refresh();
    },
  });
  const busy = convert.isPending || move.isPending;
  const open_ = (stages.data ?? []).filter((s) => s.group === "open").sort((a, b) => a.sort - b.sort);

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={mode === "convert" ? t("تحويل العميل إلى صفقة", "Convert the lead to a deal") : t("نقل الصفقة إلى مسار آخر", "Move the deal to another pipeline")}
      description={
        mode === "convert"
          ? t("تُنشأ جهة اتصال وصفقة في Bitrix، ويصبح العميل «محوّل». تبدأ رحلة الصفقة فورًا.", "A contact and a deal are created in Bitrix and the lead becomes Converted. The deal journey starts at once.")
          : t("تتغير الصفقة في Bitrix وتتفاعل رحلتها فورًا.", "The deal changes in Bitrix and its journey reacts at once.")
      }
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={() => onOpenChange(false)} />
          <Button kind="primary" icon="send" label={mode === "convert" ? t("تحويل", "Convert") : t("نقل", "Move")} disabled={!pipeline || busy} onClick={() => (mode === "convert" ? convert.mutate() : move.mutate())} />
        </>
      }
    >
      <ErrorAlert error={pipelines.error ?? stages.error ?? convert.error ?? move.error} />
      {pipelines.isLoading ? (
        <Loading />
      ) : (
        <div className="b2b-grid b2b-grid--2">
          <SelectField
            showLabel
            fullWidth
            size="md"
            label={t("المسار", "Pipeline")}
            value={pipeline}
            onChange={setPipeline}
            options={(pipelines.data?.pipelines ?? []).map((p) => ({ value: p.id, label: p.id === pipelines.data?.sales_academy_pipeline ? `${p.name} ★` : p.name }))}
          />
          <SelectField
            showLabel
            fullWidth
            size="md"
            label={t("المرحلة", "Stage")}
            value={stage}
            onChange={setStage}
            options={[{ value: FIRST_OPEN, label: t("أول مرحلة مفتوحة", "First open stage") }, ...open_.map((s) => ({ value: s.id, label: s.name }))]}
          />
          {mode === "convert" ? (
            <>
              <Field id="convert-amount" label={t("المبلغ (اختياري)", "Amount (optional)")} type="number" min={0} value={amount} onChange={setAmount} dir="ltr" />
              <Field id="convert-currency" label={t("العملة", "Currency")} value={currency} options={[["SAR", "SAR"], ["AED", "AED"], ["EGP", "EGP"], ["USD", "USD"]]} onChange={setCurrency} />
            </>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
