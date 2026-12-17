import { useQuery } from "@tanstack/react-query";

import { Badge, Card } from "@/components/ui/kit";
import { whatsapp, whatsappKeys } from "@/lib/api/whatsapp";
import { useT } from "@/lib/i18n";
import { metaStatus } from "@/features/whatsapp/labels";

/** Templates of other campaigns on the same number: to look at only. */
export function OtherTemplatesCard() {
  const t = useT();
  const list = useQuery({ queryKey: whatsappKeys.messages, queryFn: () => whatsapp.messages() });
  const rows = list.data?.other_templates ?? [];
  if (!rows.length) return null;
  return (
    <Card title={t(`قوالب حملات أخرى (${rows.length})`, `Other campaigns' templates (${rows.length})`)} className="b2b-section">
      <p className="b2b-muted">{t("على رقم واتساب نفسه، لكنها تخص حملات أخرى. تُعدَّل وتُحذف من SendPulse فقط.", "On the same WhatsApp number, but they belong to other campaigns. They can only be changed or deleted in SendPulse.")}</p>
      <details className="mt-more">
        <summary>{t("عرض القوالب", "Show the templates")}</summary>
        <ul className="wa-list">
          {rows.map((r) => (
            <li key={`${r.template}:${r.language}`} className="wa-other">
              <span className="wa-row__head"><strong className="b2b-mono" dir="ltr">{r.template}</strong> <Badge def={metaStatus(r.status)} /> <span className="b2b-muted">{r.language}{r.category ? ` · ${r.category}` : ""}</span></span>
              {r.text ? <span className="b2b-muted wa-row__text" dir="auto">{r.text}</span> : null}
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}
