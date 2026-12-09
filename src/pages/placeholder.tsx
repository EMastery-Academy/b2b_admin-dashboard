import { activeItem } from "@/config/navigation";
import { translate, useLang, useT } from "@/lib/i18n";
import { Empty, PageHead } from "@/components/ui/kit";
import { useLocation } from "react-router-dom";

/** Pages whose backend endpoints land in a later phase of the plan. */
export default function PlaceholderPage() {
  const t = useT();
  const lang = useLang();
  const item = activeItem(useLocation().pathname);
  const title = item ? translate(lang, item.title.ar, item.title.en) : "";
  return (
    <>
      <PageHead title={title} />
      <Empty icon="clock" text={item?.phase ? t(`قيد البناء: المرحلة ${item.phase} من الخطة.`, `In progress: phase ${item.phase} of the plan.`) : t("قيد البناء.", "In progress.")} />
    </>
  );
}
