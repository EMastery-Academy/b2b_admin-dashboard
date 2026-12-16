import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Alert, Badge, Button, Card, ErrorAlert, Loading } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { meetingKeys, meetings, type Meeting } from "@/lib/api/meetings";
import { useLang, useT } from "@/lib/i18n";
import { CancelMeetingModal } from "@/features/meetings/cancel-modal";
import { hostName, ksaDateTime, MEETING_STATUS, meetingErrorText } from "@/features/meetings/labels";
import { ScheduleModal } from "@/features/meetings/schedule-modal";

/** The lead's meeting on its page: schedule it, change it or cancel it. A converted lead uses its deal. */
export function MeetingCard({ leadId, bitrixLeadId, bitrixDealId, canManage }: { leadId: string; bitrixLeadId: number; bitrixDealId: number | null; canManage: boolean }) {
  const t = useT();
  const lang = useLang();
  const [scheduling, setScheduling] = useState(false);
  const [cancelling, setCancelling] = useState<Meeting | null>(null);
  const list = useQuery({ queryKey: meetingKeys.list({ lead_id: leadId }), queryFn: () => meetings.list({ lead_id: leadId }) });
  const hosts = useQuery({ queryKey: meetingKeys.hosts, queryFn: meetings.hosts, staleTime: 60_000 });
  const current = list.data?.find((m) => m.status === "scheduled") ?? null;
  const past = (list.data ?? []).filter((m) => m !== current && m.status !== "failed");
  const target = current
    ? { entity: current.entity, bitrixId: current.bitrix_id, leadId }
    : bitrixDealId
      ? { entity: "deal" as const, bitrixId: bitrixDealId, leadId }
      : { entity: "lead" as const, bitrixId: bitrixLeadId, leadId };

  return (
    <Card
      title={t("الاجتماع", "Meeting")}
      className="b2b-section"
      actions={
        canManage && list.data ? (
          current ? (
            <div className="b2b-toolbar" style={{ margin: 0 }}>
              <Button kind="soft" sm icon="edit" label={t("تعديل", "Change")} onClick={() => setScheduling(true)} />
              <Button kind="ghost" sm icon="x" label={t("إلغاء الاجتماع", "Cancel meeting")} onClick={() => setCancelling(current)} />
            </div>
          ) : (
            <Button kind="primary" sm icon="calendar" label={t("جدولة اجتماع", "Schedule meeting")} onClick={() => setScheduling(true)} />
          )
        ) : null
      }
    >
      <ErrorAlert error={meetingErrorText(list.error, t)} />
      {list.isLoading ? (
        <Loading />
      ) : current ? (
        <div className="mt-current">
          <p className="mt-current__when">{ksaDateTime(current.start_at, lang)}</p>
          <p className="b2b-muted">
            {t(`بتوقيت السعودية · ${current.duration_minutes} دقيقة`, `Saudi time · ${current.duration_minutes} minutes`)} · {hostName(hosts.data?.hosts.find((h) => h.crm_user_id === current.host_user_id), current.host_user_id)}
          </p>
          <MeetLink meeting={current} />
          <MeetingProblem meeting={current} />
        </div>
      ) : list.data ? (
        <p className="b2b-muted">{t("لا يوجد اجتماع قادم. عند الجدولة يُنشأ رابط Google Meet ويصل العميل بالبريد والواتساب.", "No upcoming meeting. Scheduling creates a Google Meet link and sends it to the customer by email and WhatsApp.")}</p>
      ) : null}
      {past.length ? (
        <details className="mt-more">
          <summary>{t(`اجتماعات سابقة (${past.length})`, `Earlier meetings (${past.length})`)}</summary>
          <ul className="mt-history">
            {past.map((m) => (
              <li key={m.meeting_id}>{ksaDateTime(m.start_at, lang)} <Badge def={MEETING_STATUS[m.status]} /></li>
            ))}
          </ul>
        </details>
      ) : null}
      <ScheduleModal target={target} meeting={current} open={scheduling} onOpenChange={setScheduling} />
      <CancelMeetingModal key={cancelling?.meeting_id ?? "none"} meeting={cancelling} onClose={() => setCancelling(null)} />
    </Card>
  );
}

export function MeetLink({ meeting }: { meeting: Meeting }) {
  const t = useT();
  if (!meeting.meet_link) return <span className="b2b-muted">{t("لا رابط بعد", "No link yet")}</span>;
  const link = meeting.meet_link;
  return (
    <span className="mt-link">
      <a className="b2b-mono" href={link} target="_blank" rel="noreferrer">{link.replace("https://", "")}</a>
      <Button kind="ghost" sm icon="copy" aria-label={t("نسخ الرابط", "Copy the link")} onClick={() => void navigator.clipboard.writeText(link).then(() => toast.success(t("نُسخ الرابط", "Link copied")))} />
    </span>
  );
}

export function MeetingProblem({ meeting }: { meeting: Meeting }) {
  const t = useT();
  if (meeting.status !== "scheduled" || (!meeting.last_error && meeting.crm_synced)) return null;
  if (meeting.last_error?.includes("deleted in Google"))
    return <Alert kind="warning" title={t("حُذف الحدث من تقويم Google", "The event was deleted in Google Calendar")}>{t("ألغِ الاجتماع أو غيّر موعده من هنا ليصل التحديث للعميل.", "Cancel or change the meeting here so the customer is told.")}</Alert>;
  if (!meeting.crm_synced)
    return <Alert kind="warning" title={t("لم يصل الموعد إلى Bitrix بعد", "Bitrix does not have this time yet")}>{t("تُعاد المحاولة تلقائيًا كل بضع دقائق.", "It is retried automatically every few minutes.")}</Alert>;
  return <Alert kind="warning" title={t("ملاحظة على هذا الاجتماع", "A note on this meeting")}>{meeting.last_error}</Alert>;
}
