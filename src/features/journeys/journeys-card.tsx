import { Link, useNavigate } from "react-router-dom";

import { Alert, Badge, Button, Card } from "@/components/ui/kit";
import { JourneySwitch } from "@/features/journeys/switch";
import { journeyBadge, journeyVersionText } from "@/features/journeys/labels";
import type { JourneySummary } from "@/lib/api/journeys";
import { useCan } from "@/lib/auth/store";
import { useLang, useT } from "@/lib/i18n";

/** The Sales Academy journeys: what starts each one, whether it is on, and the way into its editor. */
export function JourneysCard({ active, journeys }: { active: boolean; journeys: JourneySummary[] }) {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const canEdit = useCan("journeys.edit");
  return (
    <Card title={t("رحلات العملاء", "Customer journeys")} className="b2b-section">
      <p className="b2b-muted">{t("الرسائل التي تصل للعميل من التسجيل حتى الربح. التعديل يسري على من يدخل الرحلة بعد النشر.", "The messages a customer gets from registering to winning. An edit applies to customers who enter after you publish.")}</p>
      {active ? null : <Alert kind="warning" title={t("التعديلات هنا لا تعمل الآن", "Edits here have no effect right now")}>{t("أُوقفت الرحلات القابلة للتعديل على الخادم، وتعمل الرحلات الأصلية بدلًا منها.", "Editable journeys are switched off on the server; the original ones run instead.")}</Alert>}
      <ul className="jr-list">
        {journeys.map((j) => (
          <li key={j.key} className="jr-row">
            <div className="jr-row__main">
              <div className="jr-row__head">
                <Link to={`/flows/journey/${j.key}`}><strong>{j.title[lang]}</strong></Link>
                <Badge def={journeyBadge(j)} />
                {j.has_changes ? <Badge def={{ label: { ar: "تعديلات غير منشورة", en: "Unpublished edits" }, tone: "info" }} /> : null}
              </div>
              <p>{t("تبدأ", "Starts")}: {j.starts[lang]}</p>
              <p className="b2b-muted">
                {t(`الرسائل: ${j.messages}`, `Messages: ${j.messages}`)} · {t(`العملاء فيها الآن: ${j.runs_active}`, `Customers in it now: ${j.runs_active}`)} · {journeyVersionText(j, t)}
              </p>
            </div>
            <div className="jr-row__actions">
              <Button sm kind="soft" icon={canEdit ? "edit" : "layers"} label={canEdit ? t("تعديل", "Edit") : t("عرض", "View")} onClick={() => navigate(`/flows/journey/${j.key}`)} />
              {canEdit ? <JourneySwitch journey={j} /> : null}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
