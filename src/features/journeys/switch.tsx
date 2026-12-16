import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ErrorAlert } from "@/components/ui/kit";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { Toggle } from "@/features/flows/toggle";
import { journeyKeys, journeysApi, type JourneySummary } from "@/lib/api/journeys";
import { useLang, useT } from "@/lib/i18n";

/** On/off for one journey, after a confirmation that says what happens to customers already in it. */
export function JourneySwitch({ journey: j }: { journey: JourneySummary }) {
  const t = useT();
  const lang = useLang();
  const client = useQueryClient();
  const [next, setNext] = useState<boolean | null>(null);
  const change = useMutation({
    mutationFn: (on: boolean) => journeysApi.setEnabled(j.key, on),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: journeyKeys.all });
      setNext(null);
    },
  });
  const name = j.title[lang];
  return (
    <>
      <Toggle checked={j.enabled} label={t(`تشغيل رحلة ${name}`, `${name} journey on`)} disabled={change.isPending} onChange={setNext} />
      <ConfirmModal
        open={next !== null}
        onOpenChange={(open) => !open && setNext(null)}
        tone={next ? "primary" : "danger"}
        title={next ? t(`تشغيل رحلة «${name}»؟`, `Turn the “${name}” journey on?`) : t(`إيقاف رحلة «${name}»؟`, `Turn the “${name}” journey off?`)}
        message={
          <>
            {next
              ? t("يدخلها العملاء الجدد من الآن.", "Customers enter it from now on.")
              : j.runs_active
                ? t(`لا يدخلها أحد، ويتوقف ${j.runs_active} عميل فيها الآن قبل رسالتهم التالية ولا يكملون لاحقًا.`, `Nobody enters it, and the ${j.runs_active} customer(s) in it now stop before their next message. They do not resume later.`)
                : t("لا يدخلها أحد حتى تشغّلها.", "Nobody enters it until you turn it on.")}
            <ErrorAlert error={change.error} />
          </>
        }
        confirmLabel={next ? t("تشغيل", "Turn on") : t("إيقاف", "Turn off")}
        loading={change.isPending}
        onConfirm={() => next !== null && change.mutate(next)}
      />
    </>
  );
}
