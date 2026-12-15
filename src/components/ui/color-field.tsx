import type { ReactNode } from "react";

import { useT } from "@/lib/i18n";

export const HEX_RE = /^#[0-9a-f]{6}$/i;

/**
 * A hex colour: swatch picker + text input (LTR). Empty means "use the default", so the text can be
 * cleared; an invalid value is shown as invalid and never sent to the picker.
 */
export function ColorField({
  id,
  label,
  value,
  onChange,
  fallback,
  help,
  disabled,
}: {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  /** What empty falls back to; shown as the placeholder and in the swatch. */
  fallback: string;
  help?: ReactNode;
  disabled?: boolean;
}) {
  const t = useT();
  const valid = !value || HEX_RE.test(value);
  return (
    <div className="ma-field es-field">
      <label className="ma-label" htmlFor={id}>{label}</label>
      <div className="es-color">
        <input
          type="color"
          aria-label={t("اختيار اللون", "Pick a colour")}
          value={valid && value ? value.toLowerCase() : fallback.toLowerCase()}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        />
        <input
          id={id}
          className="ma-input es-input"
          dir="ltr"
          placeholder={fallback}
          value={value}
          aria-invalid={!valid || undefined}
          onChange={(e) => onChange(e.target.value.trim())}
          disabled={disabled}
        />
      </div>
      {help ? <span className="ma-help">{help}</span> : null}
    </div>
  );
}
