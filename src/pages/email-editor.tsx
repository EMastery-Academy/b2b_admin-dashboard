import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { emailKeys, emails, type EmailDetail, type EmailDoc, type EmailMeta, type Sample } from "@/lib/api/emails";
import { useAuth, useCan } from "@/lib/auth/store";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { Seg } from "@/features/crm/ui";
import { BlockList } from "@/features/email-studio/block-list";
import { LinesField, TagText, TagsProvider, type TagOption } from "@/features/email-studio/fields";
import { KIND_LABELS, STATE_BADGES, errorsByBlock } from "@/features/email-studio/model";
import { PreviewPane } from "@/features/email-studio/preview";

type SaveState = "saved" | "dirty" | "saving" | "invalid" | "conflict" | "error";

function problem(error: unknown): { status: number; errors: string[]; current?: number; message: string } | null {
  if (!(error instanceof ApiError)) return null;
  const d = error.details.detail as { errors?: string[]; current_revision?: number; message?: string } | string | undefined;
  if (typeof d === "object" && d) return { status: error.status, errors: d.errors ?? [], current: d.current_revision, message: d.message ?? error.message };
  return { status: error.status, errors: [], message: typeof d === "string" ? d : error.message };
}

export default function EmailEditorPage() {
  const { key = "" } = useParams();
  const detail = useQuery({ queryKey: emailKeys.detail(key), queryFn: () => emails.get(key), staleTime: Infinity, refetchOnWindowFocus: false });
  const t = useT();
  if (detail.isLoading) return <Loading />;
  if (!detail.data)
    return (
      <>
        <PageHead title={key} back={{ href: "/emails", label: t("استوديو البريد", "Email studio") }} />
        <ErrorAlert error={detail.error} />
      </>
    );
  return <Editor key={`${key}:${detail.dataUpdatedAt}`} detail={detail.data} />;
}

function Editor({ detail }: { detail: EmailDetail }) {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const canEdit = useCan("emails.edit");
  const canPublish = useCan("emails.publish");
  const me = useAuth((s) => s.admin?.email ?? "");
  const key = detail.template_key;

  const [doc, setDocState] = useState<EmailDoc>(detail.draft);
  const [revision, setRevision] = useState(detail.draft_revision);
  const [state, setStateRaw] = useState<SaveState>("saved");
  const [errors, setErrors] = useState<string[]>([]);
  const [conflictAt, setConflictAt] = useState<number | null>(null);
  const [dialog, setDialog] = useState<null | "publish" | "unpublish" | "versions" | "reset" | "test">(null);
  // What the autosave timer reads: updated in handlers, never during render.
  const live = useRef({ doc: detail.draft, revision: detail.draft_revision, state: "saved" as SaveState, inFlight: false });
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const setState = (next: SaveState) => {
    live.current.state = next;
    setStateRaw(next);
  };
  const setDoc = (next: EmailDoc) => {
    live.current.doc = next;
    setDocState(next);
    if (live.current.state !== "conflict") {
      setState("dirty");
      schedule();
    }
  };
  const setMeta = (patch: Partial<EmailMeta>) => {
    const meta = { ...doc.meta, ...patch } as EmailMeta & Record<string, unknown>;
    for (const k of Object.keys(patch)) if (meta[k] === "" || meta[k] === undefined) delete meta[k];
    setDoc({ ...doc, meta });
  };

  const library = useQuery({ queryKey: emailKeys.library, queryFn: emails.library, staleTime: 5 * 60_000 });
  const tags = useMemo<TagOption[]>(() => {
    const vars = Object.entries(library.data?.variables ?? {}).map(([tag, v]) => ({ tag, label: v.label, group: t("بيانات العميل والموعد", "Customer & meeting") }));
    const links = detail.link_names.map((n) => ({ tag: `links.${n}`, label: n, group: t("روابط المحتوى", "Content links") }));
    const webinar = [
      { tag: "webinar.title", label: t("عنوان الويبينار", "Webinar title") },
      { tag: "webinar.date_label", label: t("تاريخ الويبينار", "Webinar date") },
      { tag: "webinar.time_label", label: t("وقت الويبينار", "Webinar time") },
      { tag: "webinar.platform", label: t("المنصة", "Platform") },
      { tag: "webinar.speaker_name", label: t("المتحدث", "Speaker") },
      { tag: "webinar.link", label: t("رابط الويبينار", "Webinar link") },
      { tag: "webinar.link_label", label: t("نص زر الويبينار", "Webinar button label") },
    ].map((o) => ({ ...o, group: t("الويبينار", "Webinar") }));
    return [...vars, ...links, ...webinar];
  }, [library.data, detail.link_names, t]);

  // ---------------------------------------------------------------- autosave (optimistic revision)
  const save = useMutation({
    mutationFn: (p: { doc: EmailDoc; base: number }) => emails.saveDraft(key, p.doc, p.base),
    onMutate: () => {
      live.current.inFlight = true;
    },
    onSettled: () => {
      live.current.inFlight = false;
    },
    onSuccess: (out, p) => {
      live.current.revision = out.draft_revision;
      setRevision(out.draft_revision);
      setErrors([]);
      if (p.doc === live.current.doc) setState("saved");
      else {
        setState("dirty");
        schedule();
      }
      void client.invalidateQueries({ queryKey: emailKeys.library });
    },
    onError: (error) => {
      const p = problem(error);
      if (p?.status === 409) {
        setConflictAt(p.current ?? null);
        setState("conflict");
      } else if (p?.status === 422) {
        setErrors(p.errors.length ? p.errors : [p.message]);
        setState("invalid");
      } else setState("error");
    },
  });

  /** Saves 1.2 s after the last edit; an edit made while a save is in flight saves right after it. */
  function schedule() {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 1200);
  }
  function flush() {
    const l = live.current;
    if (!canEdit || l.state !== "dirty") return;
    if (l.inFlight) return schedule();
    setState("saving");
    save.mutate({ doc: l.doc, base: l.revision });
  }

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (state === "dirty" || state === "saving" || state === "invalid" || state === "conflict") e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  const saveNow = () => {
    setState("saving");
    save.mutate({ doc: live.current.doc, base: live.current.revision });
  };
  const reloadLatest = () => client.invalidateQueries({ queryKey: emailKeys.detail(key) });
  const keepMine = () => {
    if (conflictAt === null) return;
    setState("saving");
    save.mutate({ doc: live.current.doc, base: conflictAt });
    setConflictAt(null);
  };

  // ---------------------------------------------------------------- publish & friends
  const refreshAll = () => {
    void client.invalidateQueries({ queryKey: emailKeys.library });
    void client.invalidateQueries({ queryKey: emailKeys.versions(key) });
  };
  const [note, setNote] = useState("");
  const publish = useMutation({
    mutationFn: () => emails.publish(key, revision, note.trim()),
    onSuccess: (out) => {
      toast.success(t(`نُشرت النسخة ${out.published_version}`, `Published version ${out.published_version}`), t("الرسائل القادمة تستخدمها.", "Upcoming sends use it."));
      setDialog(null);
      setNote("");
      refreshAll();
      void reloadLatest();
    },
  });
  const unpublish = useMutation({
    mutationFn: () => emails.unpublish(key),
    onSuccess: () => {
      toast.success(t("أُلغي النشر", "Unpublished"), t("الرسالة تعود لقالب الكود.", "Sends go back to the code version."));
      setDialog(null);
      refreshAll();
      void reloadLatest();
    },
  });
  const reset = useMutation({
    mutationFn: () => emails.code(key),
    onSuccess: (out) => {
      setDoc(out.document);
      setDialog(null);
      toast.info(t("حُمّلت نسخة الكود في المسودة", "Code version loaded into the draft"));
    },
  });

  const blockErrors = useMemo(() => errorsByBlock(errors), [errors]);
  const metaErrors = blockErrors.get(-1) ?? [];
  const published = detail.published_version ? (detail.published && JSON.stringify(detail.published) !== JSON.stringify(doc) ? "changed" : "published") : revision ? "draft" : "code";
  const canPublishNow = canPublish && state === "saved" && revision > 0;

  return (
    <TagsProvider value={tags}>
      <PageHead
        title={<span dir="auto">{doc.meta.subject || key}</span>}
        back={{ href: "/emails", label: t("استوديو البريد", "Email studio") }}
        status={<Badge def={STATE_BADGES[published]} />}
        sub={
          <span className="es-sub">
            <span className="b2b-mono">{key}</span>
            <span>{KIND_LABELS[detail.kind]?.[lang]}</span>
            {detail.published_version ? <span>{t(`منشور v${detail.published_version}`, `Published v${detail.published_version}`)} · {formatDateTime(detail.published_at)}</span> : null}
            {detail.used_by.length ? <span title={detail.used_by.join("\n")}>{t("تستخدمها", "Used by")}: <bdi>{detail.used_by.slice(0, 2).join("، ")}</bdi>{detail.used_by.length > 2 ? ` +${detail.used_by.length - 2}` : ""}</span> : null}
          </span>
        }
        actions={
          <div className="b2b-toolbar" style={{ margin: 0 }}>
            <SaveIndicator state={state} revision={revision} onRetry={saveNow} />
            <Button kind="ghost" sm icon="history" label={t("النسخ", "Versions")} onClick={() => setDialog("versions")} />
            {canEdit ? <Button kind="ghost" sm icon="refresh" label={t("نسخة الكود", "Code version")} onClick={() => setDialog("reset")} /> : null}
            {canEdit ? <Button kind="soft" sm icon="send" label={t("إرسال تجربة", "Send test")} onClick={() => setDialog("test")} /> : null}
            {canPublish && detail.published_version ? <Button kind="ghost" sm icon="x" label={t("إلغاء النشر", "Unpublish")} onClick={() => setDialog("unpublish")} /> : null}
            {canPublish ? (
              <Button
                kind="primary"
                sm
                icon="check"
                label={t("نشر", "Publish")}
                disabled={!canPublishNow}
                title={canPublishNow ? undefined : t("احفظ المسودة أولًا", "Save the draft first")}
                onClick={() => setDialog("publish")}
              />
            ) : null}
          </div>
        }
      />

      {state === "conflict" ? (
        <Alert kind="warning" title={t("عدّل شخص آخر هذه المسودة", "Someone else changed this draft")}>
          <p>{t("حمّل آخر نسخة (تضيع تعديلاتك) أو احفظ نسختك فوقها.", "Load the latest (your edits are lost) or save yours over it.")}</p>
          <div className="b2b-toolbar" style={{ margin: 0 }}>
            <Button kind="soft" sm label={t("تحميل الأحدث", "Load latest")} onClick={() => void reloadLatest()} />
            <Button kind="primary" sm label={t("حفظ نسختي", "Keep mine")} onClick={keepMine} />
          </div>
        </Alert>
      ) : null}
      {!canEdit ? <Alert kind="info" title={t("عرض فقط: لا تملك صلاحية التعديل", "View only: you can't edit emails")} /> : null}
      {detail.seeded_from === "blank" ? (
        <Alert kind="info" title={t("لا يوجد نص تسويقي لهذه الرسالة بعد", "This email has no marketing copy yet")}>
          {t("اكتب النص هنا ثم انشره لتبدأ الأتمتة باستخدامه.", "Write it here and publish it for the automation to use it.")}
        </Alert>
      ) : null}

      <div className="es-layout">
        <div className="es-editor">
          <Card title={t("العنوان والمقدمة", "Subject & header")}>
            <fieldset disabled={!canEdit} className="es-fieldset">
              <div className="ma-field es-field">
                <label className="ma-label" htmlFor="m-subject">{t("عنوان الرسالة", "Subject")}<span aria-hidden="true" className="ma-req"> *</span></label>
                <TagText id="m-subject" value={doc.meta.subject ?? ""} onChange={(v) => setMeta({ subject: v })} invalid={metaErrors.some((e) => e.startsWith("meta.subject"))} />
              </div>
              <div className="ma-field es-field">
                <label className="ma-label" htmlFor="m-pre">{t("نص المعاينة في صندوق الوارد", "Inbox preview text")}</label>
                <TagText id="m-pre" value={doc.meta.preheader ?? ""} onChange={(v) => setMeta({ preheader: v })} placeholder={t("فارغ = أول سطر من النص", "Empty = the first line of text")} />
              </div>
              <div className="es-row es-row--2">
                <div className="ma-field es-field">
                  <label className="ma-label" htmlFor="m-eyebrow">{t("الشارة فوق العنوان", "Eyebrow")}</label>
                  <TagText id="m-eyebrow" value={doc.meta.eyebrow ?? ""} onChange={(v) => setMeta({ eyebrow: v })} />
                </div>
                <div className="ma-field es-field">
                  <label className="ma-label" htmlFor="m-heading">{t("العنوان الرئيسي", "Heading")}</label>
                  <TagText id="m-heading" value={doc.meta.heading ?? ""} onChange={(v) => setMeta({ heading: v })} />
                </div>
              </div>
              <div className="ma-field es-field">
                <label className="ma-label" htmlFor="m-sub">{t("العنوان الفرعي", "Subheading")}</label>
                <TagText id="m-sub" value={doc.meta.subheading ?? ""} onChange={(v) => setMeta({ subheading: v })} />
              </div>
              <HeroFields meta={doc.meta} onChange={(hero) => setMeta({ hero })} />
              <ThemeFields doc={doc} onChange={(theme) => setDoc({ ...doc, theme })} />
            </fieldset>
            {metaErrors.length ? (
              <ul className="es-errors" role="alert">{metaErrors.map((e) => <li key={e}>{e}</li>)}</ul>
            ) : null}
          </Card>

          <Card title={t("محتوى الرسالة", "Body")} className="b2b-section">
            <BlockList blocks={doc.blocks} onChange={(blocks) => setDoc({ ...doc, blocks })} errors={blockErrors} videoSlots={detail.video_slots} readOnly={!canEdit} />
          </Card>
        </div>

        <PreviewPane templateKey={key} doc={doc} />
      </div>

      <Modal
        open={dialog === "publish"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("نشر هذه النسخة؟", "Publish this version?")}
        size="sm"
        footer={
          <>
            <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={() => setDialog(null)} />
            <Button kind="primary" icon="check" label={t("نشر", "Publish")} disabled={publish.isPending} onClick={() => publish.mutate()} />
          </>
        }
      >
        <p>{t("كل رسالة تُرسل بعد النشر تستخدم هذا التصميم بدل الحالي.", "Every send after publishing uses this design instead of the current one.")}</p>
        <div className="ma-field es-field">
          <label className="ma-label" htmlFor="pub-note">{t("ملاحظة النسخة (اختياري)", "Version note (optional)")}</label>
          <input id="pub-note" className="ma-input es-input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </div>
        <ErrorAlert error={publish.error} />
      </Modal>
      <ConfirmModal
        open={dialog === "unpublish"}
        onOpenChange={(o) => !o && setDialog(null)}
        tone="warning"
        title={t("إلغاء النشر؟", "Unpublish?")}
        message={t("تعود الرسائل لقالب الكود أو نص التسويق. تبقى المسودة والنسخ السابقة.", "Sends go back to the code builder or marketing copy. The draft and history stay.")}
        confirmLabel={t("إلغاء النشر", "Unpublish")}
        loading={unpublish.isPending}
        onConfirm={() => unpublish.mutate()}
      />
      <ConfirmModal
        open={dialog === "reset"}
        onOpenChange={(o) => !o && setDialog(null)}
        tone="warning"
        title={t("تحميل نسخة الكود في المسودة؟", "Load the code version into the draft?")}
        message={t("تستبدل المسودة الحالية بالرسالة كما يرسلها الكود. لا يتغير المنشور حتى تنشر.", "Replaces the draft with the email as the code sends it. Nothing goes live until you publish.")}
        confirmLabel={t("تحميل", "Load")}
        loading={reset.isPending}
        onConfirm={() => reset.mutate()}
      />
      <VersionsDialog
        open={dialog === "versions"}
        onClose={() => setDialog(null)}
        templateKey={key}
        canEdit={canEdit}
        onLoad={(d) => {
          setDoc(d);
          setDialog(null);
          toast.info(t("حُمّلت النسخة في المسودة", "Version loaded into the draft"));
        }}
      />
      <TestDialog open={dialog === "test"} onClose={() => setDialog(null)} templateKey={key} doc={doc} me={me} />
    </TagsProvider>
  );
}

function SaveIndicator({ state, revision, onRetry }: { state: SaveState; revision: number; onRetry: () => void }) {
  const t = useT();
  const text: Record<SaveState, string> = {
    saved: revision ? t(`محفوظ · مراجعة ${revision}`, `Saved · revision ${revision}`) : t("لم تُعدّل بعد", "Not edited yet"),
    dirty: t("تعديلات غير محفوظة", "Unsaved changes"),
    saving: t("يحفظ…", "Saving…"),
    invalid: t("لم تُحفظ: صحّح الأخطاء", "Not saved: fix the errors"),
    conflict: t("تعارض في الحفظ", "Save conflict"),
    error: t("تعذّر الحفظ", "Save failed"),
  };
  return (
    <span className="es-save" data-state={state} role="status" aria-live="polite">
      {text[state]}
      {state === "error" ? (
        <button type="button" className="es-link" onClick={onRetry}>{t("إعادة المحاولة", "Retry")}</button>
      ) : null}
    </span>
  );
}

function HeroFields({ meta, onChange }: { meta: EmailMeta; onChange: (hero: EmailMeta["hero"] | undefined) => void }) {
  const t = useT();
  const hero = meta.hero;
  return (
    <details className="es-conditions" open={Boolean(hero)}>
      <summary>{t("بطاقة رئيسية ملوّنة (اختياري)", "Coloured hero card (optional)")}</summary>
      {hero ? (
        <>
          <div className="es-row es-row--2">
            <div className="ma-field es-field">
              <label className="ma-label" htmlFor="h-chip">{t("الشارة", "Chip")}</label>
              <TagText id="h-chip" value={hero.chip ?? ""} onChange={(v) => onChange({ ...hero, chip: v })} />
            </div>
            <div className="ma-field es-field">
              <label className="ma-label" htmlFor="h-title">{t("العنوان", "Title")}</label>
              <TagText id="h-title" value={hero.title ?? ""} onChange={(v) => onChange({ ...hero, title: v })} />
            </div>
          </div>
          <div className="ma-field es-field">
            <label className="ma-label" htmlFor="h-lines">{t("السطور", "Lines")}</label>
            <LinesField id="h-lines" label={t("السطور", "Lines")} value={hero.lines ?? []} onChange={(lines) => onChange({ ...hero, lines })} />
          </div>
          <Button kind="ghost" sm icon="trash" label={t("إزالة البطاقة", "Remove the card")} onClick={() => onChange(undefined)} />
        </>
      ) : (
        <Button kind="soft" sm icon="plus" label={t("إضافة بطاقة", "Add a card")} onClick={() => onChange({ chip: "", title: meta.heading ?? "عنوان", lines: [] })} />
      )}
    </details>
  );
}

function ThemeFields({ doc, onChange }: { doc: EmailDoc; onChange: (theme: EmailDoc["theme"]) => void }) {
  const t = useT();
  const accent = doc.theme.accent ?? "";
  const valid = !accent || /^#[0-9a-f]{6}$/i.test(accent);
  return (
    <div className="es-row es-row--2">
      <div className="ma-field es-field">
        <label className="ma-label" htmlFor="t-accent">{t("لون العلامة", "Accent colour")}</label>
        <div className="es-color">
          <input type="color" aria-label={t("اختيار اللون", "Pick a colour")} value={valid && accent ? accent : "#ff6555"} onChange={(e) => onChange({ ...doc.theme, accent: e.target.value })} />
          <input
            id="t-accent"
            className="ma-input es-input"
            dir="ltr"
            placeholder="#ff6555"
            value={accent}
            aria-invalid={!valid || undefined}
            onChange={(e) => {
              const v = e.target.value.trim();
              const theme = { ...doc.theme };
              if (v) theme.accent = v;
              else delete theme.accent;
              onChange(theme);
            }}
          />
        </div>
        <span className="ma-help">{t("فارغ = المرجاني الافتراضي", "Empty = the default coral")}</span>
      </div>
      <div className="ma-field es-field">
        <span className="ma-label">{t("رأس الرسالة", "Header")}</span>
        <Seg
          value={doc.theme.header ?? "logo"}
          onChange={(header) => onChange({ ...doc.theme, header })}
          label={t("رأس الرسالة", "Header")}
          options={[{ value: "logo", label: t("الشعار", "Logo") }, { value: "none", label: t("بدون", "None") }]}
        />
      </div>
    </div>
  );
}

function VersionsDialog({ open, onClose, templateKey, canEdit, onLoad }: { open: boolean; onClose: () => void; templateKey: string; canEdit: boolean; onLoad: (d: EmailDoc) => void }) {
  const t = useT();
  const versions = useQuery({ queryKey: emailKeys.versions(templateKey), queryFn: () => emails.versions(templateKey), enabled: open });
  const load = useMutation({ mutationFn: (v: number) => emails.version(templateKey, v), onSuccess: (out) => onLoad(out.document) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={t("النسخ المنشورة", "Published versions")} size="md">
      {versions.isLoading ? <Loading /> : <ErrorAlert error={versions.error ?? load.error} />}
      {versions.data && !versions.data.length ? <p className="b2b-muted">{t("لم تُنشر أي نسخة بعد.", "Nothing published yet.")}</p> : null}
      {versions.data?.length ? (
        <table className="ma-table">
          <thead>
            <tr><th>{t("النسخة", "Version")}</th><th>{t("نشرها", "By")}</th><th>{t("التاريخ", "When")}</th><th>{t("ملاحظة", "Note")}</th><th /></tr>
          </thead>
          <tbody>
            {versions.data.map((v) => (
              <tr key={v.version}>
                <td>v{v.version}</td>
                <td className="b2b-mono">{v.published_by ?? "—"}</td>
                <td>{formatDateTime(v.published_at)}</td>
                <td dir="auto">{v.note ?? "—"}</td>
                <td>{canEdit ? <Button kind="ghost" sm label={t("تحميل في المسودة", "Load into draft")} disabled={load.isPending} onClick={() => load.mutate(v.version)} /> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </Modal>
  );
}

function TestDialog({ open, onClose, templateKey, doc, me }: { open: boolean; onClose: () => void; templateKey: string; doc: EmailDoc; me: string }) {
  const t = useT();
  const [to, setTo] = useState("");
  const [sample, setSample] = useState<Sample>("lead");
  const send = useMutation({
    mutationFn: () => emails.test(templateKey, { document: doc, sample, to: to.trim() || undefined }),
    onSuccess: (out) => {
      toast.success(t("أُرسلت رسالة التجربة", "Test email sent"), out.sent_to);
      onClose();
    },
  });
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("إرسال رسالة تجربة", "Send a test email")}
      size="sm"
      footer={
        <>
          <Button kind="ghost" label={t("إلغاء", "Cancel")} onClick={onClose} />
          <Button kind="primary" icon="send" label={t("إرسال", "Send")} disabled={send.isPending} onClick={() => send.mutate()} />
        </>
      }
    >
      <p className="b2b-muted">
        {t("تُرسل المسودة الحالية ببيانات تجريبية، والعنوان يبدأ بـ «[اختبار]». المستلم: بريدك أو عنوان في CRM_TEST_RECIPIENTS.", "Sends the current draft with sample data; the subject starts with “[اختبار]”. Recipient: your own address or one in CRM_TEST_RECIPIENTS.")}
      </p>
      <div className="ma-field es-field">
        <label className="ma-label" htmlFor="test-to">{t("إلى", "To")}</label>
        <input id="test-to" className="ma-input es-input" dir="ltr" type="email" value={to} placeholder={me} onChange={(e) => setTo(e.target.value)} />
      </div>
      <div className="ma-field es-field">
        <span className="ma-label">{t("البيانات التجريبية", "Sample data")}</span>
        <Seg value={sample} onChange={setSample} label={t("البيانات التجريبية", "Sample data")} options={[{ value: "lead", label: t("عميل محتمل", "Lead") }, { value: "deal", label: t("صفقة", "Deal") }]} />
      </div>
      <ErrorAlert error={send.error} />
    </Modal>
  );
}
