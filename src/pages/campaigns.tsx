import { useState } from "react";
import { useMutation } from "@tanstack/react-query";

import { Alert, Button, Card, ErrorAlert, Field, FormActions, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { crm, type Json } from "@/lib/api/crm";
import { useCan } from "@/lib/auth/store";
import { useT } from "@/lib/i18n";

type Form = {
  campaign_id: string; title: string; starts_at: string; link: string; lines: string; link_label: string;
  speaker_name: string; speaker_title: string; platform: string; audience_tag: string; exclude_tags: string;
};

const EMPTY: Form = {
  campaign_id: "", title: "", starts_at: "", link: "https://", lines: "", link_label: "", speaker_name: "", speaker_title: "",
  platform: "Zoom", audience_tag: "SA-Nurture", exclude_tags: "SA-Won",
};

/** Matrix row 20: webinar invitation. Always counts the audience first (dry run), then sends once per campaign id. */
export default function CampaignsPage() {
  const t = useT();
  const canSend = useCan("campaigns.send");
  const [form, setForm] = useState<Form>(EMPTY);
  const [preview, setPreview] = useState<Json | null>(null);
  const [confirm, setConfirm] = useState(false);
  const set = (k: keyof Form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setPreview(null);
  };

  const body = (dry_run: boolean) => ({
    campaign_id: form.campaign_id.trim(),
    title: form.title.trim(),
    // The input is a KSA wall time; send it with the +03:00 offset.
    starts_at: `${form.starts_at}:00+03:00`,
    link: form.link.trim(),
    lines: form.lines.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 6),
    link_label: form.link_label.trim() || null,
    speaker_name: form.speaker_name.trim() || null,
    speaker_title: form.speaker_title.trim() || null,
    platform: form.platform.trim() || "Zoom",
    audience_tag: form.audience_tag.trim(),
    exclude_tags: form.exclude_tags.split(",").map((x) => x.trim()).filter(Boolean),
    dry_run,
  });

  const dry = useMutation({ mutationFn: () => crm.webinar(body(true)), onSuccess: setPreview });
  const send = useMutation({ mutationFn: () => crm.webinar(body(false)), onSuccess: (out) => { setConfirm(false); setPreview(out); } });

  if (!canSend)
    return (
      <>
        <PageHead title={t("الحملات", "Campaigns")} />
        <Alert kind="info" title={t("لا تملك صلاحية إرسال الحملات", "You can't send campaigns")} />
      </>
    );

  const sent = preview && preview.dry_run === false;
  return (
    <>
      <PageHead title={t("حملة ويبينار", "Webinar campaign")} sub={t("دعوة كل من يحمل وسمًا معينًا. احسب الجمهور أولًا ثم أرسل.", "Invite everyone with a tag. Count the audience first, then send.")} />
      <Card>
        <form
          className="ma-form"
          onSubmit={(e) => {
            e.preventDefault();
            dry.mutate();
          }}
        >
          <div className="b2b-grid b2b-grid--2">
            <Field id="campaign_id" label={t("معرّف الحملة", "Campaign id")} value={form.campaign_id} onChange={set("campaign_id")} required pattern="[a-z0-9-]{3,60}" hint={t("أحرف إنجليزية صغيرة وأرقام وشرطات؛ تُرسل مرة واحدة لكل معرّف", "lowercase, digits, dashes; each id sends once")} />
            <Field id="title" label={t("العنوان", "Title")} value={form.title} onChange={set("title")} required minLength={3} />
            <Field id="starts_at" label={t("الموعد (بتوقيت السعودية)", "Starts (KSA time)")} type="datetime-local" value={form.starts_at} onChange={set("starts_at")} required />
            <Field id="link" label={t("رابط الانضمام", "Join link")} type="url" value={form.link} onChange={set("link")} required pattern="https://.+" />
            <Field id="platform" label={t("المنصة", "Platform")} value={form.platform} onChange={set("platform")} />
            <Field id="link_label" label={t("نص الزر", "Button label")} value={form.link_label} onChange={set("link_label")} />
            <Field id="speaker_name" label={t("المتحدث", "Speaker")} value={form.speaker_name} onChange={set("speaker_name")} />
            <Field id="speaker_title" label={t("صفة المتحدث", "Speaker title")} value={form.speaker_title} onChange={set("speaker_title")} />
            <Field id="audience_tag" label={t("الجمهور (وسم)", "Audience tag")} value={form.audience_tag} onChange={set("audience_tag")} required />
            <Field id="exclude_tags" label={t("استثناء الوسوم", "Exclude tags")} value={form.exclude_tags} onChange={set("exclude_tags")} hint={t("مفصولة بفواصل", "comma separated")} />
          </div>
          <Field id="lines" label={t("سطور الدعوة (حتى 6)", "Invitation lines (up to 6)")} type="textarea" rows={4} value={form.lines} onChange={set("lines")} />
          <FormActions>
            <Button kind="soft" type="submit" icon="users" label={t("احسب الجمهور", "Count audience")} disabled={dry.isPending} />
            <Button kind="primary" icon="send" label={t("إرسال الدعوات", "Send invitations")} disabled={!preview || preview.dry_run !== true || send.isPending} onClick={() => setConfirm(true)} />
          </FormActions>
        </form>
        <ErrorAlert error={dry.error ?? send.error} />
        {preview ? (
          <Alert kind={sent ? "success" : "info"} title={sent ? t(`بدأ الإرسال إلى ${preview.audience} جهة`, `Sending to ${preview.audience} contacts`) : t(`الجمهور: ${preview.audience}`, `Audience: ${preview.audience}`)}>
            {Array.isArray(preview.sample) && preview.sample.length ? <span className="b2b-mono">{(preview.sample as string[]).join(", ")}</span> : null}
            {sent ? <span className="b2b-mono">{String(preview.workflow_id ?? "")}</span> : null}
          </Alert>
        ) : null}
      </Card>

      <ConfirmModal
        open={confirm}
        onOpenChange={setConfirm}
        tone="warning"
        title={t("إرسال الدعوات الآن؟", "Send the invitations now?")}
        message={t(`سيُرسل البريد إلى ${preview?.audience ?? 0} جهة اتصال. لا يمكن إعادة نفس المعرّف.`, `Emails ${preview?.audience ?? 0} contacts. The same campaign id can't run again.`)}
        confirmLabel={t("إرسال", "Send")}
        loading={send.isPending}
        onConfirm={() => send.mutate()}
      />
    </>
  );
}
