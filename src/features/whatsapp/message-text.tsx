import { useRef, type ReactNode } from "react";

import type { TemplateButton } from "@/lib/api/whatsapp";
import { useLang, useT } from "@/lib/i18n";
import { variableName } from "@/features/whatsapp/labels";

type Variable = { name: string; example: string };
const LIMIT = 1024;

/** The message text with a button per variable, inserted at the cursor. */
export function MessageTextField({ value, onChange, variables, readOnly, invalid }: { value: string; onChange: (text: string) => void; variables: Variable[]; readOnly?: boolean; invalid?: boolean }) {
  const t = useT();
  const lang = useLang();
  const box = useRef<HTMLTextAreaElement>(null);
  const insert = (name: string) => {
    const el = box.current;
    const at = el?.selectionStart ?? value.length;
    const tag = `{${name}}`;
    onChange(value.slice(0, at) + tag + value.slice(el?.selectionEnd ?? at));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + tag.length, at + tag.length); });
  };
  return (
    <div>
      <label className="ma-label" htmlFor="wa-text">{t("نص الرسالة", "Message text")}</label>
      <textarea id="wa-text" ref={box} className="ma-input ma-textarea" rows={9} maxLength={LIMIT} value={value} readOnly={readOnly} aria-describedby="wa-help" aria-invalid={invalid} onChange={(e) => onChange(e.target.value)} />
      <p id="wa-help" className="b2b-muted">{value.length} / {LIMIT} · {t("لا تبدأ الرسالة ولا تنتهي بمتغير.", "The text cannot start or end with a variable.")}</p>
      {readOnly ? null : (
        <div className="mt-slots__list" role="group" aria-label={t("إضافة متغير", "Insert a variable")}>
          {variables.map((v) => (
            <button key={v.name} type="button" className="ma-chip" onClick={() => insert(v.name)}>+ {variableName(v.name, lang)}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The message as WhatsApp shows it, variables filled with samples. */
export function MessagePreview({ text, variables, header, footer, buttons = [] }: { text: string; variables: Variable[]; header?: string | null; footer?: string | null; buttons?: TemplateButton[] }): ReactNode {
  const t = useT();
  const sample = variables.reduce((out, v) => out.replaceAll(`{${v.name}}`, v.example), text);
  return (
    <div>
      <p className="ma-label">{t("كما يراها العميل", "As the customer sees it")}</p>
      <div className="wa-preview">
        <div className="wa-bubble" dir="auto">
          {header ? <strong className="wa-bubble__head" dir="auto">{header}</strong> : null}
          <span>{sample || "…"}</span>
          {footer ? <small className="wa-bubble__foot" dir="auto">{footer}</small> : null}
        </div>
        {buttons.map((b, i) => <span key={i} className="wa-bubble__button" dir="auto">{b.type === "URL" ? "↗ " : "↩ "}{b.text || "…"}</span>)}
      </div>
    </div>
  );
}
