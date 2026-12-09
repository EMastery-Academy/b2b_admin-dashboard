/* oxlint-disable react/only-export-components -- the tag context travels with its fields */
import { createContext, useContext, useRef, useState } from "react";

import { IconButton } from "@/components/ui/kit";
import { useT } from "@/lib/i18n";

/** Merge tags offered by every text field of the open editor (variables + `links.*` + video slots). */
export type TagOption = { tag: string; label: string; group: string };

const TagsCtx = createContext<TagOption[]>([]);
export const TagsProvider = TagsCtx.Provider;

export function useTags(): TagOption[] {
  return useContext(TagsCtx);
}

/** `<select>` that inserts `{tag}`; native so it works with the keyboard and screen readers. */
function TagPicker({ onPick, urlOnly }: { onPick: (tag: string) => void; urlOnly?: boolean }) {
  const t = useT();
  const tags = useTags().filter((o) => !urlOnly || isUrlTag(o.tag));
  const groups = [...new Set(tags.map((o) => o.group))];
  return (
    <select
      className="es-tagpick"
      aria-label={t("إدراج وسم", "Insert a merge tag")}
      title={t("إدراج وسم", "Insert a merge tag")}
      value=""
      onChange={(e) => e.target.value && onPick(e.target.value)}
    >
      <option value="">{"{ }"}</option>
      {groups.map((g) => (
        <optgroup key={g} label={g}>
          {tags.filter((o) => o.group === g).map((o) => (
            <option key={o.tag} value={o.tag}>{`${o.label} · {${o.tag}}`}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

export function isUrlTag(tag: string): boolean {
  return tag.endsWith("_url") || tag.endsWith("_link") || tag.startsWith("links.");
}

type TextProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  rows?: number;
  url?: boolean;
  placeholder?: string;
  invalid?: boolean;
  "aria-label"?: string;
};

/** Text input with a merge-tag picker that inserts at the caret. URLs are typed LTR. */
export function TagText({ id, value, onChange, multiline, rows = 3, url, placeholder, invalid, ...rest }: TextProps) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const insert = (tag: string) => {
    const el = ref.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const token = `{${tag}}`;
    onChange(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };
  const shared = {
    id,
    ref,
    value,
    placeholder,
    dir: url ? "ltr" : "auto",
    className: `ma-input es-input${multiline ? " es-textarea" : ""}`,
    "aria-invalid": invalid || undefined,
    "aria-label": rest["aria-label"],
  };
  return (
    <div className="es-tagfield">
      {multiline ? (
        <textarea {...shared} rows={rows} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...shared} type="text" inputMode={url ? "url" : undefined} onChange={(e) => onChange(e.target.value)} />
      )}
      <TagPicker onPick={insert} urlOnly={url} />
    </div>
  );
}

const clean = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

/** One paragraph per line. Keeps the raw text locally so typing a new line isn't swallowed. */
export function LinesField({ id, value, onChange, invalid, label }: { id: string; value: string[]; onChange: (v: string[]) => void; invalid?: boolean; label: string }) {
  const [raw, setRaw] = useState(value.join("\n"));
  // Only an outside change (restore, reset, another block's move) replaces what is being typed.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (JSON.stringify(value) !== JSON.stringify(clean(raw))) setRaw(value.join("\n"));
  }
  return (
    <TagText
      id={id}
      aria-label={label}
      multiline
      rows={Math.min(10, Math.max(3, raw.split("\n").length + 1))}
      value={raw}
      invalid={invalid}
      onChange={(text) => {
        setRaw(text);
        onChange(clean(text));
      }}
    />
  );
}

/** `[label, value]` rows (info / meta tables, links). */
export function PairsField({ id, value, onChange, url, labels }: { id: string; value: string[][]; onChange: (v: string[][]) => void; url?: boolean; labels: [string, string] }) {
  const t = useT();
  const set = (i: number, j: number, v: string) => onChange(value.map((row, k) => (k === i ? (j === 0 ? [v, row[1] ?? ""] : [row[0] ?? "", v]) : row)));
  return (
    <div className="es-rows">
      {value.map((row, i) => (
        <div className="es-row es-row--2" key={i}>
          <TagText id={`${id}-${i}-0`} aria-label={`${labels[0]} ${i + 1}`} value={row[0] ?? ""} onChange={(v) => set(i, 0, v)} placeholder={labels[0]} />
          <TagText id={`${id}-${i}-1`} aria-label={`${labels[1]} ${i + 1}`} value={row[1] ?? ""} onChange={(v) => set(i, 1, v)} placeholder={labels[1]} url={url} />
          <IconButton icon="trash" label={t("حذف الصف", "Remove row")} onClick={() => onChange(value.filter((_, k) => k !== i))} disabled={value.length <= 1} />
        </div>
      ))}
      <button type="button" className="es-add" onClick={() => onChange([...value, ["", url ? "https://" : ""]])}>
        + {t("صف", "Row")}
      </button>
    </div>
  );
}

/** `[text, icon]` items (icon lists, dark steps). The icon name is optional. */
export function IconItemsField({ id, value, onChange }: { id: string; value: string[][]; onChange: (v: string[][]) => void }) {
  const t = useT();
  const set = (i: number, j: number, v: string) => onChange(value.map((row, k) => (k === i ? (j === 0 ? [v, row[1] ?? ""] : [row[0] ?? "", v]) : row)));
  return (
    <div className="es-rows">
      {value.map((row, i) => (
        <div className="es-row es-row--icon" key={i}>
          <TagText id={`${id}-${i}`} aria-label={`${t("العنصر", "Item")} ${i + 1}`} value={row[0] ?? ""} onChange={(v) => set(i, 0, v)} />
          <input className="ma-input es-input" dir="ltr" aria-label={t("الأيقونة", "Icon")} placeholder={t("أيقونة", "icon")} value={row[1] ?? ""} maxLength={40} onChange={(e) => set(i, 1, e.target.value)} />
          <IconButton icon="trash" label={t("حذف", "Remove")} onClick={() => onChange(value.filter((_, k) => k !== i))} disabled={value.length <= 1} />
        </div>
      ))}
      <button type="button" className="es-add" onClick={() => onChange([...value, ["", ""]])}>
        + {t("عنصر", "Item")}
      </button>
    </div>
  );
}

export type Bar = { label: string; display: string; pct: number; tone: "ink" | "accent" | "soft" };

export function BarItemsField({ id, value, onChange }: { id: string; value: Bar[]; onChange: (v: Bar[]) => void }) {
  const t = useT();
  const set = (i: number, patch: Partial<Bar>) => onChange(value.map((b, k) => (k === i ? { ...b, ...patch } : b)));
  return (
    <div className="es-rows">
      {value.map((b, i) => (
        <div className="es-row es-row--bar" key={i}>
          <TagText id={`${id}-${i}-label`} aria-label={`${t("التسمية", "Label")} ${i + 1}`} value={b.label} onChange={(v) => set(i, { label: v })} placeholder={t("التسمية", "Label")} />
          <input className="ma-input es-input" aria-label={t("القيمة المعروضة", "Shown value")} placeholder={t("القيمة", "Value")} value={b.display} onChange={(e) => set(i, { display: e.target.value })} />
          <input className="ma-input es-input" type="number" min={0} max={100} aria-label={t("طول العمود ٪", "Bar length %")} value={b.pct} onChange={(e) => set(i, { pct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} />
          <select className="ma-select es-input" aria-label={t("اللون", "Tone")} value={b.tone} onChange={(e) => set(i, { tone: e.target.value as Bar["tone"] })}>
            <option value="ink">{t("داكن", "Ink")}</option>
            <option value="accent">{t("العلامة", "Accent")}</option>
            <option value="soft">{t("فاتح", "Soft")}</option>
          </select>
          <IconButton icon="trash" label={t("حذف", "Remove")} onClick={() => onChange(value.filter((_, k) => k !== i))} disabled={value.length <= 1} />
        </div>
      ))}
      <button type="button" className="es-add" onClick={() => onChange([...value, { label: "", display: "", pct: 50, tone: "soft" }])}>
        + {t("عمود", "Bar")}
      </button>
    </div>
  );
}
