import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";

import { Badge, Button, Card, Empty, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { SelectField } from "@/components/ui/select";
import { meetingKeys, meetings, type Meeting, type MeetingFilters } from "@/lib/api/meetings";
import { useCan } from "@/lib/auth/store";
import { useLang, useT } from "@/lib/i18n";
import { Seg } from "@/features/crm/ui";
import { CancelMeetingModal } from "@/features/meetings/cancel-modal";
import { hostName, ksaDateTime, ksaParts, MEETING_STATUS, meetingErrorText, toStartIso } from "@/features/meetings/labels";
import { MeetingProblem, MeetLink } from "@/features/meetings/meeting-card";
import { ScheduleModal } from "@/features/meetings/schedule-modal";

type View = "upcoming" | "past" | "cancelled";
const ALL = "all";

export default function MeetingsPage() {
  const t = useT();
  const lang = useLang();
  const canManage = useCan("meetings.manage");
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Meeting | null>(null);
  const [cancelling, setCancelling] = useState<Meeting | null>(null);
  const view = (["past", "cancelled"].includes(params.get("view") ?? "") ? params.get("view") : "upcoming") as View;
  const host = params.get("host") ?? ALL;
  const set = (key: string, value: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value === ALL || value === "upcoming") next.delete(key);
      else next.set(key, value);
      return next;
    }, { replace: true });

  const [today] = useState(() => toStartIso(ksaParts(new Date()).day, "00:00"));
  const filters: MeetingFilters = {
    ...(view === "upcoming" ? { status: "scheduled", start: today } : view === "past" ? { end: today } : { status: "cancelled" }),
    ...(host !== ALL ? { host_user_id: Number(host) } : {}),
  };
  const list = useQuery({ queryKey: meetingKeys.list(filters), queryFn: () => meetings.list(filters), refetchInterval: 60_000 });
  const hosts = useQuery({ queryKey: meetingKeys.hosts, queryFn: meetings.hosts, staleTime: 60_000 });
  const rows = (list.data ?? []).filter((m) => view !== "past" || m.status !== "cancelled");

  return (
    <>
      <PageHead
        title={t("الاجتماعات", "Meetings")}
        sub={t("اجتماعات Google Meet مع العملاء، بتوقيت السعودية", "Google Meet meetings with customers, in Saudi time")}
        actions={<Button kind="soft" icon="settings" label={t("المضيفون", "Hosts")} href="/integrations#google" />}
      />
      <div className="b2b-toolbar">
        <Seg<View>
          label={t("العرض", "View")}
          value={view}
          onChange={(v) => set("view", v)}
          options={[{ value: "upcoming", label: t("القادمة", "Upcoming") }, { value: "past", label: t("السابقة", "Past") }, { value: "cancelled", label: t("الملغاة", "Cancelled") }]}
        />
        <SelectField
          label={t("المضيف", "Host")}
          value={host}
          onChange={(v) => set("host", v)}
          options={[{ value: ALL, label: t("كل المضيفين", "All hosts") }, ...(hosts.data?.hosts ?? []).map((h) => ({ value: String(h.crm_user_id), label: hostName(h) }))]}
        />
      </div>
      <ErrorAlert error={meetingErrorText(list.error, t)} />
      {list.isLoading ? (
        <Loading />
      ) : rows.length ? (
        <Card flush>
          <div style={{ overflowX: "auto", position: "relative" }}>
            <table className="ma-table">
              <thead>
                <tr>
                  <th>{t("الموعد", "When")}</th><th>{t("العميل", "Customer")}</th><th>{t("المضيف", "Host")}</th><th>{t("الرابط", "Link")}</th><th>{t("الحالة", "Status")}</th><th><span className="sr-only">{t("إجراءات", "Actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const name = m.company || m.customer_name || `${m.entity === "deal" ? "D" : "L"}${m.bitrix_id}`;
                  return (
                    <tr key={m.meeting_id}>
                      <td>{ksaDateTime(m.start_at, lang)}<br /><span className="b2b-muted">{t(`${m.duration_minutes} دقيقة`, `${m.duration_minutes} minutes`)}</span></td>
                      <td>{m.lead_id ? <Link to={`/pipeline/${m.lead_id.toLowerCase()}`}>{name}</Link> : name}{m.company && m.customer_name ? <><br /><span className="b2b-muted">{m.customer_name}</span></> : null}</td>
                      <td>{hostName(hosts.data?.hosts.find((h) => h.crm_user_id === m.host_user_id), m.host_user_id)}</td>
                      <td><MeetLink meeting={m} /></td>
                      <td><Badge def={MEETING_STATUS[m.status]} /><MeetingProblem meeting={m} /></td>
                      <td>
                        {canManage && m.status === "scheduled" && view === "upcoming" ? (
                          <div className="mt-hosts__actions">
                            <Button kind="soft" sm icon="edit" label={t("تعديل", "Change")} onClick={() => setEditing(m)} />
                            <Button kind="ghost" sm icon="x" label={t("إلغاء", "Cancel")} onClick={() => setCancelling(m)} />
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : list.data ? (
        <Empty
          icon="calendar"
          text={view === "upcoming" ? t("لا اجتماعات قادمة. افتح صفحة العميل واختر «جدولة اجتماع».", "No upcoming meetings. Open a customer's page and choose “Schedule meeting”.") : t("لا اجتماعات هنا.", "No meetings here.")}
          action={view === "upcoming" ? <Button kind="primary" label={t("فتح مسار العملاء", "Open the pipeline")} href="/pipeline" /> : undefined}
        />
      ) : null}
      {editing ? (
        <ScheduleModal target={{ entity: editing.entity, bitrixId: editing.bitrix_id, leadId: editing.lead_id }} meeting={editing} open onOpenChange={(open) => !open && setEditing(null)} />
      ) : null}
      <CancelMeetingModal key={cancelling?.meeting_id ?? "none"} meeting={cancelling} onClose={() => setCancelling(null)} />
    </>
  );
}
