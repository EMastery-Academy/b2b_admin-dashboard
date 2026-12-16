import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { Alert, Button, ErrorAlert, Field, Loading } from "@/components/ui/kit";
import { Modal } from "@/components/ui/modal";
import { SelectField } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { crm, crmKeys } from "@/lib/api/crm";
import { meetingErrorCode, meetingKeys, meetings, type GoogleHosts, type Meeting, type MeetingEntity, type MeetingInput } from "@/lib/api/meetings";
import { dirOf, useLang, useT } from "@/lib/i18n";
import { hostName, ksaDateTime, ksaParts, meetingErrorText, nextWorkingDay, toStartIso } from "@/features/meetings/labels";

const DURATIONS = [15, 30, 45, 60, 90];
const FORM_ID = "meeting-form";

type Target = { entity: MeetingEntity; bitrixId: number; leadId?: string | null };

/** Schedule a Google Meet for a lead or deal, or change the one it has (`meeting`). */
export function ScheduleModal({ target, meeting, open, onOpenChange }: { target: Target; meeting?: Meeting | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  const hosts = useQuery({ queryKey: meetingKeys.hosts, queryFn: meetings.hosts, enabled: open, staleTime: 60_000 });
  // Only to preselect the lead's own rep; scheduling works without it.
  const record = useQuery({
    queryKey: crmKeys.bitrixRecord(target.entity, target.bitrixId),
    queryFn: () => crm.bitrixRecord(target.entity, target.bitrixId),
    enabled: open && !meeting,
    retry: false,
  });
  const ready = hosts.data && (meeting || !record.isLoading);
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={meeting ? t("تعديل الاجتماع", "Change the meeting") : t("جدولة اجتماع Google Meet", "Schedule a Google Meet")}
    >
      <ErrorAlert error={meetingErrorText(hosts.error, t)} />
      {ready ? (
        <MeetingForm
          key={meeting ? `${meeting.meeting_id}:${meeting.revision}` : "new"}
          target={target}
          meeting={meeting}
          hosts={hosts.data}
          assignee={Number(record.data?.assignee_id) || null}
          onDone={() => onOpenChange(false)}
        />
      ) : hosts.error ? null : (
        <Loading />
      )}
    </Modal>
  );
}

function MeetingForm({ target, meeting, hosts, assignee, onDone }: { target: Target; meeting?: Meeting | null; hosts: GoogleHosts; assignee: number | null; onDone: () => void }) {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const connected = hosts.hosts.filter((h) => h.status === "connected");
  const preferred = meeting?.host_user_id ?? (connected.find((h) => h.crm_user_id === assignee) ?? connected.find((h) => h.fallback) ?? connected[0])?.crm_user_id;
  const original = meeting ? ksaParts(meeting.start_at) : null;

  const [host, setHost] = useState(preferred ? String(preferred) : "");
  const [day, setDay] = useState(original?.day ?? nextWorkingDay());
  const [time, setTime] = useState(original?.time ?? "");
  const [duration, setDuration] = useState(String(meeting?.duration_minutes ?? 30));
  const [title, setTitle] = useState(meeting?.title ?? "");
  const [agenda, setAgenda] = useState(meeting?.agenda ?? "");
  const [guests, setGuests] = useState((meeting?.guests ?? []).join("\n"));
  const [force, setForce] = useState(false);
  const [now] = useState(() => Date.now());

  const slots = useQuery({
    queryKey: meetingKeys.availability(Number(host), day, Number(duration)),
    queryFn: () => meetings.availability(Number(host), day, Number(duration)),
    enabled: Boolean(host && day),
    staleTime: 30_000,
    retry: false,
  });

  const save = useMutation({
    mutationFn: () => {
      const input: MeetingInput = {
        start: toStartIso(day, time), duration_minutes: Number(duration), host_user_id: Number(host), force,
        title: title.trim() || null, agenda: agenda.trim() || null,
        guests: guests.split(/[\s,;،]+/).map((g) => g.trim()).filter(Boolean),
      };
      return meeting ? meetings.reschedule(meeting.meeting_id, meeting.revision, input) : meetings.schedule(target.entity, target.bitrixId, input);
    },
    onSuccess: (saved) => {
      if (saved.crm_synced) toast.success(meeting ? t("حُفظ التعديل في Google وBitrix", "Saved in Google and Bitrix") : t("جُدول الاجتماع وكُتب في Bitrix", "Scheduled and written to Bitrix"));
      else toast.warning(t("حُفظ في Google. تُعاد المزامنة مع Bitrix تلقائيًا خلال دقائق.", "Saved in Google. The Bitrix sync is retried automatically within minutes."));
      onDone();
      refreshMeetings(client, target.leadId);
    },
    onError: () => void slots.refetch(),
  });

  const pick = (set: (value: string) => void) => (value: string) => {
    set(value);
    setForce(false);
    save.reset();
  };
  const isOwnTime = original?.day === day && original.time === time && String(meeting?.host_user_id) === host;
  const start = time ? new Date(toStartIso(day, time)).getTime() : 0;
  const end = start + Number(duration) * 60_000;
  const taken = Boolean(start) && !isOwnTime && (slots.data?.slots ?? []).some((s) => !s.free && Date.parse(s.start) === start);
  const busy = taken || meetingErrorCode(save.error) === "host_busy";
  const past = Boolean(start) && start <= now;
  const customer = t("العميل", "The customer");
  // The kit's select box is left-to-right; mixed Arabic and Latin labels need their own direction.
  const rtl = (text: string) => <span dir={dirOf(lang)}>{text}</span>;

  if (!hosts.ready || !connected.length) {
    return (
      <Alert kind="warning" title={hosts.ready ? t("لا يوجد مضيف مربوط بعد", "No host is connected yet") : t("Google Meet غير مهيأ على الخادم", "Google Meet is not configured on the server")}>
        {hosts.ready ? t("اربط حساب Google لأحد المندوبين مرة واحدة، ثم جدول الاجتماعات من هنا. ", "Connect one rep's Google account once, then schedule from here. ") : `${hosts.problem ?? ""} `}
        <Link to="/integrations#google">{t("فتح صفحة التكاملات", "Open Integrations")}</Link>
      </Alert>
    );
  }

  return (
    <form
      id={FORM_ID}
      onSubmit={(event) => {
        event.preventDefault();
        if (time && !past && (!busy || force)) save.mutate();
      }}
    >
      {save.error && meetingErrorCode(save.error) !== "host_busy" ? <ErrorAlert error={meetingErrorText(save.error, t)} /> : null}
      <div className="mt-grid">
        <SelectField
          showLabel
          fullWidth
          size="md"
          label={t("المضيف", "Host")}
          value={host}
          onChange={pick(setHost)}
          options={connected.map((h) => ({ value: String(h.crm_user_id), label: rtl(h.crm_user_id === assignee ? `${hostName(h)} · ${t("مندوب العميل", "the customer's rep")}` : hostName(h)) }))}
        />
        <Field id="meeting-day" type="date" required label={t("اليوم", "Day")} value={day} min={ksaParts(new Date(now)).day} onChange={pick(setDay)} />
        <SelectField showLabel fullWidth size="md" label={t("المدة", "Duration")} value={duration} onChange={pick(setDuration)} options={[...new Set([...DURATIONS, Number(duration)])].sort((a, b) => a - b).map((m) => ({ value: String(m), label: rtl(t(`${m} دقيقة`, `${m} minutes`)) }))} />
        <Field id="meeting-time" type="time" required label={t("الوقت (السعودية)", "Time (Saudi)")} value={time} onChange={pick(setTime)} dir="ltr" />
      </div>

      <div className="mt-slots" aria-busy={slots.isFetching}>
        {slots.error ? (
          <ErrorAlert title={t("تعذّرت قراءة التقويم", "Couldn't read the calendar")} error={meetingErrorText(slots.error, t)} />
        ) : slots.isLoading ? (
          <Loading />
        ) : (
          <>
            <p className="b2b-muted">
              {slots.data && !slots.data.working_day
                ? t("هذا يوم عطلة في السعودية. ما زال بإمكانك اختيار وقت.", "This is a weekend day in Saudi Arabia. You can still pick a time.")
                : t("الأوقات المتاحة في تقويم المضيف. المشطوب مشغول.", "Free times in the host's calendar. Crossed-out times are busy.")}
            </p>
            <div className="mt-slots__list" role="group" aria-label={t("الأوقات المتاحة", "Available times")}>
              {(slots.data?.slots ?? []).filter((s) => Date.parse(s.start) > now).map((s) => {
                const at = ksaParts(s.start).time;
                return (
                  <button key={s.start} type="button" className="ma-chip mt-slot" data-busy={!s.free || undefined} aria-pressed={time === at} aria-label={s.free ? at : t(`${at}، مشغول`, `${at}, busy`)} onClick={() => pick(setTime)(at)}>
                    {at}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {past ? <Alert kind="danger" title={t("هذا الوقت مضى. اختر وقتًا لاحقًا.", "This time has passed. Pick a later one.")} /> : null}
      {busy ? (
        <Alert kind="warning" title={t("المضيف مشغول في هذا الوقت", "The host is busy at this time")}>
          <label className="mt-check">
            <input type="checkbox" checked={force} onChange={(event) => setForce(event.target.checked)} />
            {t("جدول رغم ذلك", "Schedule anyway")}
          </label>
        </Alert>
      ) : null}

      <details className="mt-more" open={Boolean(meeting?.agenda || meeting?.guests.length)}>
        <summary>{t("العنوان والأجندة وضيوف إضافيون (اختياري)", "Title, agenda and extra guests (optional)")}</summary>
        <div className="mt-more__body">
          <Field id="meeting-title" label={t("عنوان الاجتماع", "Title")} value={title} maxLength={200} onChange={setTitle} placeholder={t("جلسة أكاديمية المبيعات | اسم الشركة", "Sales Academy session | company name")} />
          <Field id="meeting-agenda" type="textarea" rows={3} label={t("الأجندة", "Agenda")} value={agenda} maxLength={2000} onChange={setAgenda} hint={t("يراها العميل في دعوة التقويم.", "The customer sees it in the calendar event.")} />
          <Field id="meeting-guests" type="textarea" rows={2} dir="ltr" label={t("ضيوف إضافيون", "Extra guests")} value={guests} onChange={setGuests} hint={t("بريد واحد في كل سطر. يُضافون للحدث، ولا ترسل لهم Google دعوة.", "One email per line. They are added to the event; Google does not email them.")} />
        </div>
      </details>

      <div className="mt-summary">
        {time && !past ? (
          <p>
            <strong>{ksaDateTime(toStartIso(day, time), lang)}</strong> {t("حتى", "to")} {ksaParts(new Date(end)).time} · {hostName(connected.find((h) => String(h.crm_user_id) === host))}
            <br />
            <span className="b2b-muted">
              {isOwnTime
                ? t("الوقت والمضيف لم يتغيرا، فلن تصل رسالة جديدة ما لم يتغير الرابط.", "Time and host are unchanged, so no new message goes out unless the link changes.")
                : t(`${customer} يستلم الآن بريد وواتساب التأكيد، ثم التذكيرات قبل 24 ساعة و3 ساعات و15 دقيقة.`, `${customer} gets the email and WhatsApp confirmation now, then reminders 24 hours, 3 hours and 15 minutes before.`)}
            </span>
          </p>
        ) : (
          <p className="b2b-muted">{t("اختر وقتًا للمتابعة.", "Pick a time to continue.")}</p>
        )}
        <div className="mt-summary__actions">
          <Button kind="ghost" label={t("إغلاق", "Close")} onClick={onDone} />
          <Button kind="primary" type="submit" icon="check" disabled={!time || past || (busy && !force) || save.isPending} label={save.isPending ? t("جارٍ الحفظ…", "Saving…") : meeting ? t("حفظ التعديل", "Save changes") : t("جدولة وإرسال للعميل", "Schedule and tell the customer")} />
        </div>
      </div>
    </form>
  );
}

/** The journey reacts a moment after the save, so the lead is read twice. */
// oxlint-disable-next-line react/only-export-components -- shared by the meeting views
export function refreshMeetings(client: ReturnType<typeof useQueryClient>, leadId?: string | null) {
  const run = () => {
    void client.invalidateQueries({ queryKey: meetingKeys.all });
    if (leadId) void client.invalidateQueries({ queryKey: crmKeys.lead(leadId) });
  };
  run();
  window.setTimeout(run, 4000);
}
