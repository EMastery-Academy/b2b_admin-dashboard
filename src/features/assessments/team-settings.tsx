import { useState } from "react";
import { useMutation } from "@tanstack/react-query";

import { Button } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { needsProblem } from "@/features/needs/autosave";
import type { Assessment, TeamSettings } from "@/lib/api/assessments";
import { useT } from "@/lib/i18n";
import { NumberField } from "./fields";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type Props = {
  assessment: Assessment;
  settings: TeamSettings;
  onSettings: (settings: TeamSettings) => void;
  readOnly: boolean;
  /** Everything typed so far is saved. */
  saved: boolean;
  saveSlug: (slug: string) => Promise<void>;
};

export function TeamSettingsForm({ assessment: a, settings, onSettings, readOnly, saved, saveSlug }: Props) {
  const t = useT();
  const [notify, setNotify] = useState((settings.notify ?? []).join("\n"));
  const [slug, setSlug] = useState(a.slug);
  const emails = notify.split(/[\s,،;]+/).filter(Boolean);
  const wrong = emails.filter((email) => !EMAIL.test(email));
  const save = useMutation({ mutationFn: saveSlug, onSuccess: () => toast.success(t("تغيّر الرابط", "Link changed")) });
  const published = a.versions.length > 0;

  return (
    <>
      <form
        className="ma-field es-field"
        onSubmit={(e) => {
          e.preventDefault();
          if (SLUG.test(slug) && slug !== a.slug && saved) save.mutate(slug);
        }}
      >
        <label className="ma-label" htmlFor="as-slug">{t("رابط الصفحة", "Page link")}</label>
        <span className="as-slug" dir="ltr">
          <span className="b2b-muted">/assessments/</span>
          <input id="as-slug" className="ma-input es-input" maxLength={60} value={slug} readOnly={readOnly || published} aria-invalid={!SLUG.test(slug)} onChange={(e) => setSlug(e.target.value.trim().toLowerCase())} />
          {readOnly || published || slug === a.slug ? null : <Button type="submit" kind="soft" sm label={t("حفظ الرابط", "Save link")} disabled={!SLUG.test(slug) || !saved || save.isPending} />}
        </span>
        {save.error ? <span className="ma-help as-issue">{needsProblem(save.error)?.issues[0]?.message ?? t("تعذّر الحفظ. أعد المحاولة.", "Couldn't save. Try again.")}</span> : null}
        <span className="ma-help">
          {published ? t("ثابت بعد أول نشر، حتى تبقى روابط النتائج المرسلة تعمل.", "Fixed after the first publish, so result links already sent keep working.") : t("حروف إنجليزية صغيرة وأرقام وشرطات. يثبت بعد أول نشر.", "Small English letters, numbers and dashes. Fixed after the first publish.")}
        </span>
      </form>
      <div className="ma-field es-field">
        <label className="ma-label" htmlFor="as-notify">{t("من يصله إشعار كل عميل؟ (بريد في كل سطر)", "Who is emailed about each lead? (one per line)")}</label>
        <textarea
          id="as-notify"
          className="ma-input es-input es-textarea"
          dir="ltr"
          rows={3}
          value={notify}
          readOnly={readOnly}
          aria-invalid={wrong.length > 0}
          onChange={(e) => {
            setNotify(e.target.value);
            const next = e.target.value.split(/[\s,،;]+/).filter(Boolean);
            if (next.length <= 10 && next.every((email) => EMAIL.test(email))) onSettings({ ...settings, notify: next });
          }}
        />
        {wrong.length ? <span className="ma-help as-issue">{t("بريد غير صحيح، ولم يُحفظ بعد:", "Not a valid email, not saved yet:")} <bdi>{wrong[0]}</bdi></span> : null}
        {emails.length > 10 ? <span className="ma-help as-issue">{t("10 عناوين كحد أقصى.", "10 addresses at most.")}</span> : null}
        <span className="ma-help">{t("فارغ: يصل إلى المستلم الافتراضي للنماذج.", "Empty: goes to the forms' default recipient.")}</span>
      </div>
      <NumberField
        label={t("رقم المسؤول في Bitrix (اختياري)", "Bitrix user id of the owner (optional)")}
        path="/settings/assigned_by_id"
        min={1}
        max={1_000_000}
        value={settings.assigned_by_id}
        onChange={(id) => {
          if (id === null || id >= 1) onSettings({ ...settings, assigned_by_id: id });
        }}
        hint={t("فارغ: المسؤول الافتراضي للنماذج.", "Empty: the forms' default owner.")}
      />
    </>
  );
}
