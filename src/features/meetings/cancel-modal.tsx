import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ConfirmModal } from "@/components/ui/confirm-modal";
import { toast } from "@/components/ui/toast";
import { meetings, type Meeting } from "@/lib/api/meetings";
import { useLang, useT } from "@/lib/i18n";
import { ksaDateTime, meetingErrorText } from "@/features/meetings/labels";
import { refreshMeetings } from "@/features/meetings/schedule-modal";

export function CancelMeetingModal({ meeting, onClose }: { meeting: Meeting | null; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const [notify, setNotify] = useState(true);
  const cancel = useMutation({
    mutationFn: () => meetings.cancel(meeting!.meeting_id, notify),
    onSuccess: () => {
      toast.success(notify ? t("أُلغي الاجتماع ويُبلَّغ العميل الآن", "Cancelled; the customer is being told now") : t("أُلغي الاجتماع دون إبلاغ العميل", "Cancelled without telling the customer"));
      refreshMeetings(client, meeting?.lead_id);
      onClose();
    },
    onError: (error) => toast.error(meetingErrorText(error, t) ?? ""),
  });
  return (
    <ConfirmModal
      open={meeting !== null}
      onOpenChange={(open) => !open && onClose()}
      tone="danger"
      title={t("إلغاء الاجتماع؟", "Cancel this meeting?")}
      message={
        <>
          <span>
            {meeting ? `${meeting.company || meeting.customer_name || ""} · ${ksaDateTime(meeting.start_at, lang)}` : null}
            <br />
            {t("يُحذف من تقويم Google ومن Bitrix وتتوقف التذكيرات.", "It is removed from Google Calendar and Bitrix, and the reminders stop.")}
          </span>
          <br />
          <label className="mt-check">
            <input type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} />
            {t("أبلغ العميل بالبريد والواتساب", "Tell the customer by email and WhatsApp")}
          </label>
        </>
      }
      cancelLabel={t("رجوع", "Go back")}
      confirmLabel={t("إلغاء الاجتماع", "Cancel meeting")}
      loading={cancel.isPending}
      onConfirm={() => cancel.mutate()}
    />
  );
}
