import { useId, useState } from "react";

import { IconButton } from "@/components/ui/kit";
import { Icon } from "@/components/ui/icon";
import type { Block } from "@/lib/api/emails";
import { useLang, useT } from "@/lib/i18n";
import { BLOCKS, BLOCK_BY_TYPE, type FieldSpec } from "./model";
import { BarItemsField, IconItemsField, LinesField, PairsField, TagText, useTags, type Bar } from "./fields";

type Props = {
  blocks: Block[];
  onChange: (blocks: Block[]) => void;
  errors: Map<number, string[]>;
  videoSlots: string[];
  readOnly?: boolean;
};

/** The email body: an ordered list of blocks, each with its own form. One block is open at a time. */
export function BlockList({ blocks, onChange, errors, videoSlots, readOnly }: Props) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState<number | null>(null);

  const update = (i: number, next: Block) => onChange(blocks.map((b, k) => (k === i ? next : b)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
    setOpen(open === i ? j : open === j ? i : open);
  };
  const remove = (i: number) => {
    onChange(blocks.filter((_, k) => k !== i));
    setOpen(null);
  };
  const duplicate = (i: number) => {
    onChange([...blocks.slice(0, i + 1), structuredClone(blocks[i]), ...blocks.slice(i + 1)]);
    setOpen(i + 1);
  };
  const add = (type: string) => {
    const at = open === null ? blocks.length : open + 1;
    onChange([...blocks.slice(0, at), BLOCK_BY_TYPE[type].make(), ...blocks.slice(at)]);
    setOpen(at);
  };

  return (
    <div className="es-blocks">
      <ol className="es-blocklist">
        {blocks.map((block, i) => {
          const spec = BLOCK_BY_TYPE[block.type];
          const errs = errors.get(i) ?? [];
          const isOpen = open === i;
          return (
            <li key={i} className="es-block" data-open={isOpen || undefined} data-invalid={errs.length ? true : undefined}>
              <div className="es-block__head">
                <button type="button" className="es-block__toggle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)}>
                  <Icon name={spec?.icon ?? "file"} />
                  <span className="es-block__type">{spec ? spec.label[lang] : block.type}</span>
                  <span className="es-block__summary">{summary(block)}</span>
                  {block.when || block.unless ? (
                    <span className="es-chip" title={t("يظهر بشرط", "Conditional")}>
                      {block.when ? `${t("إذا", "if")} ${block.when}` : `${t("إلا إذا", "unless")} ${block.unless}`}
                    </span>
                  ) : null}
                  {errs.length ? <span className="es-chip es-chip--danger">{errs.length}</span> : null}
                </button>
                {readOnly ? null : (
                  <span className="es-block__tools">
                    <IconButton icon="up" label={t("لأعلى", "Move up")} onClick={() => move(i, -1)} disabled={i === 0} />
                    <IconButton icon="down" label={t("لأسفل", "Move down")} onClick={() => move(i, 1)} disabled={i === blocks.length - 1} />
                    <IconButton icon="copy" label={t("تكرار", "Duplicate")} onClick={() => duplicate(i)} />
                    <IconButton icon="trash" label={t("حذف", "Delete")} onClick={() => remove(i)} disabled={blocks.length <= 1} />
                  </span>
                )}
              </div>
              {isOpen ? (
                <div className="es-block__body">
                  {spec?.hint ? <p className="b2b-muted es-block__hint">{spec.hint[lang]}</p> : null}
                  <fieldset disabled={readOnly} className="es-fieldset">
                    {spec ? spec.fields.map((field) => <BlockField key={field.key} index={i} field={field} block={block} onChange={(b) => update(i, b)} videoSlots={videoSlots} />) : null}
                    <Conditions block={block} onChange={(b) => update(i, b)} />
                  </fieldset>
                  {errs.length ? (
                    <ul className="es-errors" role="alert">
                      {errs.map((e) => <li key={e}>{e.replace(/^blocks\[\d+\]\.?/, "")}</li>)}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {readOnly ? null : (
        <label className="es-addblock">
          <Icon name="plus" />
          <select
            aria-label={t("إضافة قسم", "Add a block")}
            value=""
            onChange={(e) => e.target.value && add(e.target.value)}
          >
            <option value="">{open === null ? t("إضافة قسم في النهاية…", "Add a block at the end…") : t("إضافة قسم بعد المفتوح…", "Add a block after the open one…")}</option>
            {BLOCKS.map((b) => (
              <option key={b.type} value={b.type}>{b.label[lang]}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

function summary(block: Block): string {
  const pick = (v: unknown): string => {
    if (typeof v === "string") return v;
    if (Array.isArray(v)) return v.length ? pick(v[0]) : "";
    if (v && typeof v === "object") return pick((v as Record<string, unknown>).label ?? "");
    return "";
  };
  for (const key of ["label", "lines", "text", "title", "items", "steps", "date", "name", "src", "slot", "url", "now_text"]) {
    const s = pick(block[key]);
    if (s) return s.length > 70 ? `${s.slice(0, 70)}…` : s;
  }
  return "";
}

function BlockField({ index, field, block, onChange, videoSlots }: { index: number; field: FieldSpec; block: Block; onChange: (b: Block) => void; videoSlots: string[] }) {
  const lang = useLang();
  const t = useT();
  const id = `b${index}-${field.key}`;
  const value = block[field.key];
  const set = (v: unknown) => {
    const next: Block = { ...block, [field.key]: v };
    if (v === "" || v === undefined || v === null) delete next[field.key];
    onChange(next);
  };
  const label = field.label[lang];
  let control;
  switch (field.kind) {
    case "text":
    case "url":
    case "textarea":
      control = <TagText id={id} value={String(value ?? "")} onChange={set} url={field.kind === "url"} multiline={field.kind === "textarea"} />;
      break;
    case "lines":
      control = <LinesField id={id} label={label} value={Array.isArray(value) ? (value as string[]) : []} onChange={set} />;
      break;
    case "choice":
      control = (
        <select id={id} className="ma-select es-input" value={String(value ?? field.options?.[0]?.[0] ?? "")} onChange={(e) => set(e.target.value)}>
          {field.options?.map(([v, l]) => <option key={v} value={v}>{l[lang]}</option>)}
        </select>
      );
      break;
    case "int":
      control = (
        <input
          id={id}
          className="ma-input es-input es-input--num"
          type="number"
          min={field.min}
          max={field.max}
          value={typeof value === "number" ? value : ""}
          onChange={(e) => set(e.target.value === "" ? undefined : Math.round(Number(e.target.value)))}
        />
      );
      break;
    case "pairs":
    case "url_pairs":
      control = (
        <PairsField
          id={id}
          value={Array.isArray(value) ? (value as string[][]) : []}
          onChange={set}
          url={field.kind === "url_pairs"}
          labels={field.kind === "url_pairs" ? [t("النص", "Label"), t("الرابط", "Link")] : [t("العنوان", "Label"), t("القيمة", "Value")]}
        />
      );
      break;
    case "icon_items":
      control = <IconItemsField id={id} value={(Array.isArray(value) ? value : []).map((it) => (Array.isArray(it) ? (it as string[]) : [String(it), ""]))} onChange={set} />;
      break;
    case "bar_items":
      control = <BarItemsField id={id} value={Array.isArray(value) ? (value as Bar[]) : []} onChange={set} />;
      break;
    case "slot":
      control = (
        <select id={id} className="ma-select es-input" value={String(value ?? "")} onChange={(e) => set(e.target.value)}>
          <option value="">{t("بدون خانة (رابط مباشر)", "No slot (direct URL)")}</option>
          {[...new Set([...videoSlots, ...(value ? [String(value)] : [])])].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      );
      break;
  }
  const grouped = field.kind === "pairs" || field.kind === "url_pairs" || field.kind === "icon_items" || field.kind === "bar_items";
  return (
    <div className="ma-field es-field">
      {grouped ? <span className="ma-label">{label}{field.required ? <span aria-hidden="true" className="ma-req"> *</span> : null}</span> : (
        <label className="ma-label" htmlFor={id}>{label}{field.required ? <span aria-hidden="true" className="ma-req"> *</span> : null}</label>
      )}
      {control}
      {field.hint ? <span className="ma-help">{field.hint[lang]}</span> : null}
    </div>
  );
}

/** `when` / `unless`: show the block only when a tag has a value (or doesn't). */
function Conditions({ block, onChange }: { block: Block; onChange: (b: Block) => void }) {
  const t = useT();
  const tags = useTags();
  const list = useId();
  const set = (key: "when" | "unless", v: string) => {
    const next: Block = { ...block };
    const tag = v.replace(/[{}\s]/g, "");
    if (tag) next[key] = tag;
    else delete next[key];
    onChange(next);
  };
  return (
    <details className="es-conditions" open={Boolean(block.when || block.unless)}>
      <summary>{t("شرط الظهور", "Show conditions")}</summary>
      <datalist id={list}>
        {tags.map((o) => <option key={o.tag} value={o.tag}>{o.label}</option>)}
        <option value="extra.offer_quote">{t("عرض السعر", "Offer quote")}</option>
      </datalist>
      <div className="es-row es-row--2">
        <label className="ma-field es-field">
          <span className="ma-label">{t("يظهر فقط إذا وُجد", "Only when this has a value")}</span>
          <input className="ma-input es-input" dir="ltr" list={list} value={block.when ?? ""} onChange={(e) => set("when", e.target.value)} placeholder="meeting_link" />
        </label>
        <label className="ma-field es-field">
          <span className="ma-label">{t("يختفي إذا وُجد", "Hidden when this has a value")}</span>
          <input className="ma-input es-input" dir="ltr" list={list} value={block.unless ?? ""} onChange={(e) => set("unless", e.target.value)} placeholder="meeting_link" />
        </label>
      </div>
    </details>
  );
}
