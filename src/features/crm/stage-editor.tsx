import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Button, ErrorAlert, Field, IconButton } from "@/components/ui/kit";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { crm, crmKeys, type StageMapRow } from "@/lib/api/crm";
import { useT } from "@/lib/i18n";

/** Bitrix's own stages: renaming is fine, deleting is refused (the backend also refuses No Answer rungs). */
const SYSTEM = new Set(["NEW", "CONVERTED", "JUNK", "WON", "LOSE", "PREPARATION"]);

function isSystemStage(row: StageMapRow): boolean {
  return SYSTEM.has(row.bitrix_stage_id.replace(/^C\d+:/, ""));
}

function pipelineOf(row: StageMapRow): string | null {
  return row.entity_type === "deal" ? String(row.category_id) : null;
}

function useResync() {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: crmKeys.stages });
    void client.invalidateQueries({ queryKey: ["crm", "bitrix-stages"] });
    void client.invalidateQueries({ queryKey: crmKeys.bitrixPipelines });
  };
}

/** Header actions: add a lead status / deal stage, or a new deal pipeline. */
export function StageEditorActions() {
  const t = useT();
  const resync = useResync();
  const [open, setOpen] = useState<"stage" | "pipeline" | null>(null);
  const [kind, setKind] = useState<"lead" | "deal">("lead");
  const [pipeline, setPipeline] = useState("0");
  const [name, setName] = useState("");
  const [color, setColor] = useState("#39A8EF");
  const pipelines = useQuery({ queryKey: crmKeys.bitrixPipelines, queryFn: crm.bitrixPipelines, enabled: open === "stage", staleTime: 60_000 });
  const close = () => {
    setOpen(null);
    setName("");
  };
  const createStage = useMutation({
    mutationFn: () => crm.createStage({ kind, name: name.trim(), color, pipeline: kind === "deal" ? pipeline : null }),
    onSuccess: (r) => {
      toast.success(t(`أُضيفت المرحلة «${r.created.name}» (${r.created.id}) في Bitrix`, `Stage "${r.created.name}" (${r.created.id}) added in Bitrix`));
      close();
      resync();
    },
  });
  const createPipeline = useMutation({
    mutationFn: () => crm.createPipeline(name.trim()),
    onSuccess: (r) => {
      toast.success(t(`أُنشئ المسار «${r.created.name}» (C${r.created.id})`, `Pipeline "${r.created.name}" (C${r.created.id}) created`));
      close();
      resync();
    },
  });
  const busy = createStage.isPending || createPipeline.isPending;

  return (
    <>
      <Button kind="soft" icon="plus" label={t("مرحلة جديدة", "Add stage")} onClick={() => setOpen("stage")} />
      <Button kind="soft" icon="plus" label={t("مسار صفقات جديد", "Add pipeline")} onClick={() => setOpen("pipeline")} />
      <Modal
        open={open !== null}
        onOpenChange={(o) => !o && close()}
        size="sm"
        title={open === "pipeline" ? t("مسار صفقات جديد في Bitrix", "New deal pipeline in Bitrix") : t("مرحلة جديدة في Bitrix", "New stage in Bitrix")}
        description={
          open === "stage" && kind === "lead"
            ? t("مراحل العملاء مشتركة مع كل حملات Bitrix؛ تظهر لكل الفرق.", "Lead statuses are shared by every Bitrix campaign; every team sees it.")
            : undefined
        }
        footer={
          <>
            <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={close} />
            <Button kind="primary" icon="check" label={t("إضافة", "Add")} disabled={!name.trim() || busy} onClick={() => (open === "pipeline" ? createPipeline.mutate() : createStage.mutate())} />
          </>
        }
      >
        <ErrorAlert error={createStage.error ?? createPipeline.error ?? pipelines.error} />
        {open === "stage" ? (
          <>
            <Field id="stage-kind" label={t("النوع", "Kind")} value={kind} options={[["lead", t("مرحلة عميل", "Lead status")], ["deal", t("مرحلة صفقة", "Deal stage")]]} onChange={(v) => setKind(v as "lead" | "deal")} />
            {kind === "deal" ? (
              <Field
                id="stage-pipeline"
                label={t("المسار", "Pipeline")}
                value={pipeline}
                options={(pipelines.data?.pipelines ?? [{ id: "0", name: "General" }]).map((p) => [p.id, p.name] as [string, string])}
                onChange={setPipeline}
              />
            ) : null}
          </>
        ) : null}
        <Field id="stage-name" label={t("الاسم", "Name")} value={name} onChange={setName} required maxLength={100} />
        {open === "stage" ? <Field id="stage-color" label={t("اللون", "Colour")} type="color" value={color} onChange={setColor} /> : null}
      </Modal>
    </>
  );
}

/** Per-row rename and (for empty, non-system stages) delete. */
export function StageRowActions({ row }: { row: StageMapRow }) {
  const t = useT();
  const resync = useResync();
  const [mode, setMode] = useState<"rename" | "delete" | null>(null);
  const [name, setName] = useState(row.name ?? "");
  const rename = useMutation({
    mutationFn: () => crm.updateStage(row.entity_type, row.bitrix_stage_id, { name: name.trim(), pipeline: pipelineOf(row) }),
    onSuccess: () => {
      toast.success(t("أُعيدت التسمية في Bitrix", "Renamed in Bitrix"));
      setMode(null);
      resync();
    },
  });
  const remove = useMutation({
    mutationFn: () => crm.deleteStage(row.entity_type, row.bitrix_stage_id, pipelineOf(row)),
    onSuccess: () => {
      toast.success(t(`حُذفت المرحلة ${row.bitrix_stage_id} من Bitrix`, `Stage ${row.bitrix_stage_id} deleted in Bitrix`));
      setMode(null);
      resync();
    },
  });

  return (
    <div style={{ display: "flex", gap: 4 }}>
      <IconButton icon="edit" label={t("إعادة تسمية", "Rename")} onClick={() => { setName(row.name ?? ""); setMode("rename"); }} />
      {isSystemStage(row) ? null : <IconButton icon="trash" label={t("حذف", "Delete")} onClick={() => setMode("delete")} />}
      <Modal
        open={mode === "rename"}
        onOpenChange={(o) => !o && setMode(null)}
        size="sm"
        title={t(`إعادة تسمية ${row.bitrix_stage_id}`, `Rename ${row.bitrix_stage_id}`)}
        footer={
          <>
            <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={() => setMode(null)} />
            <Button kind="primary" icon="check" label={t("حفظ", "Save")} disabled={!name.trim() || name.trim() === row.name || rename.isPending} onClick={() => rename.mutate()} />
          </>
        }
      >
        <ErrorAlert error={rename.error} />
        <Field id={`rename-${row.bitrix_stage_id}`} label={t("الاسم", "Name")} value={name} onChange={setName} maxLength={100} />
      </Modal>
      <ConfirmModal
        open={mode === "delete"}
        onOpenChange={(o) => !o && setMode(null)}
        tone="danger"
        title={t(`حذف «${row.name ?? row.bitrix_stage_id}» من Bitrix؟`, `Delete "${row.name ?? row.bitrix_stage_id}" in Bitrix?`)}
        message={
          <>
            {t(
              "تُحذف المرحلة من Bitrix نهائيًا. يُرفض الحذف إن كان فيها أي عميل أو صفقة، أو كانت من سلم «لم يرد».",
              "The stage is removed from Bitrix for good. It is refused if any lead or deal is in it, or if it is a No Answer rung.",
            )}
            <ErrorAlert error={remove.error} />
          </>
        }
        confirmLabel={t("حذف", "Delete")}
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
