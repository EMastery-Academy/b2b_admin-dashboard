import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Button, Card, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { SelectField } from "@/components/ui/select";
import { crm, crmKeys, type Json, type StageMapRow } from "@/lib/api/crm";
import { useCan } from "@/lib/auth/store";
import { useLang, useT } from "@/lib/i18n";
import { DEAL_STAGES, LEAD_STAGES, stageLabel } from "@/features/crm/labels";
import { StageEditorActions, StageRowActions } from "@/features/crm/stage-editor";
import { JsonView } from "@/features/crm/ui";

const NONE = "__none";

/** Bitrix stage map: each portal stage → the semantic key the journeys act on (none = no automation). */
export default function StagesPage() {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const canManage = useCan("integrations.manage");
  const canEdit = useCan("stages.edit");
  const [ensurePreview, setEnsurePreview] = useState<Json | null>(null);
  const [applied, setApplied] = useState<Json | null>(null);
  const stages = useQuery({ queryKey: crmKeys.stages, queryFn: crm.stages });

  const refresh = (rows: StageMapRow[]) => client.setQueryData(crmKeys.stages, rows);
  const sync = useMutation({ mutationFn: crm.syncStages, onSuccess: refresh });
  const setKey = useMutation({
    mutationFn: (p: { row: StageMapRow; key: string | null }) => crm.setStageKey(p.row.entity_type, p.row.bitrix_stage_id, p.key),
    onSuccess: refresh,
  });
  const ensure = useMutation({
    mutationFn: (dry: boolean) => crm.ensureStages(dry),
    onSuccess: (out, dry) => {
      if (dry) setEnsurePreview(out);
      else {
        setEnsurePreview(null);
        setApplied(out);
        void client.invalidateQueries({ queryKey: crmKeys.stages });
      }
    },
  });

  const groups: ["lead" | "deal", string, [string, { ar: string; en: string }][]][] = [
    ["lead", t("مراحل العملاء", "Lead stages"), LEAD_STAGES],
    ["deal", t("مراحل الصفقات", "Deal stages"), DEAL_STAGES],
  ];

  return (
    <>
      <PageHead
        title={t("خريطة المراحل", "Stage map")}
        sub={t("ربط مراحل Bitrix بمفاتيح الرحلة. بدون مفتاح = بدون أتمتة.", "Map Bitrix stages to journey keys. No key = no automation.")}
        actions={
          canManage ? (
            <div className="b2b-toolbar" style={{ margin: 0 }}>
              {canEdit ? <StageEditorActions /> : null}
              <Button kind="soft" icon="refresh" label={t("مزامنة من Bitrix", "Sync from Bitrix")} disabled={sync.isPending} onClick={() => sync.mutate()} />
              <Button kind="soft" icon="check" label={t("فحص المراحل المطلوبة", "Check required stages")} disabled={ensure.isPending} onClick={() => ensure.mutate(true)} />
            </div>
          ) : null
        }
      />
      <ErrorAlert error={stages.error ?? sync.error ?? setKey.error ?? ensure.error} />
      {applied ? <Alert kind="success" title={t("تم التطبيق", "Applied")}><JsonView value={applied} /></Alert> : null}
      {stages.isLoading ? <Loading /> : null}

      <div className="b2b-grid b2b-grid--2">
        {groups.map(([entity, title, keys]) => {
          const rows = (stages.data ?? []).filter((r) => r.entity_type === entity).sort((a, b) => a.category_id - b.category_id || a.sort_order - b.sort_order);
          return (
            <Card key={entity} title={title} flush>
              <table className="ma-table">
                <thead><tr><th>{t("مرحلة Bitrix", "Bitrix stage")}</th><th>{t("المعرّف", "Id")}</th><th>{t("مفتاح الرحلة", "Journey key")}</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.entity_type}:${r.bitrix_stage_id}`}>
                      <td>
                        <div>{r.name ?? "—"}{r.category_id ? <span className="b2b-muted"> · C{r.category_id}</span> : null}</div>
                        {canEdit ? <StageRowActions row={r} /> : null}
                      </td>
                      <td className="b2b-mono">{r.bitrix_stage_id}</td>
                      <td style={{ minWidth: 190 }}>
                        {canManage ? (
                          <SelectField
                            label={t("مفتاح الرحلة", "Journey key")}
                            size="sm"
                            value={r.semantic_key ?? NONE}
                            onChange={(v) => setKey.mutate({ row: r, key: v === NONE ? null : v })}
                            options={[{ value: NONE, label: t("بدون أتمتة", "No automation") }, ...keys.map(([v, l]) => ({ value: v, label: l[lang] }))]}
                          />
                        ) : (
                          stageLabel(r.semantic_key, lang)
                        )}
                      </td>
                    </tr>
                  ))}
                  {!rows.length && stages.data ? <tr><td colSpan={3} className="b2b-muted">{t("لا توجد مراحل؛ زامن من Bitrix.", "No stages; sync from Bitrix.")}</td></tr> : null}
                </tbody>
              </table>
            </Card>
          );
        })}
      </div>

      <ConfirmModal
        open={Boolean(ensurePreview)}
        onOpenChange={(o) => !o && setEnsurePreview(null)}
        tone="warning"
        title={t("إنشاء المراحل الناقصة في Bitrix؟", "Create the missing stages in Bitrix?")}
        message={<JsonView value={ensurePreview} />}
        confirmLabel={t("تطبيق", "Apply")}
        loading={ensure.isPending}
        onConfirm={() => ensure.mutate(false)}
      />
    </>
  );
}
