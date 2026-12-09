import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { Badge, Card, Empty, ErrorAlert, Loading, PageHead } from "@/components/ui/kit";
import { emailKeys, emails, type EmailKind, type EmailLibraryItem, type EmailState } from "@/lib/api/emails";
import { formatDateTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { Seg } from "@/features/crm/ui";
import { KIND_LABELS, SOURCE_LABELS, STATE_BADGES } from "@/features/email-studio/model";

const KINDS: EmailKind[] = ["journey", "nurture", "marketing"];
const STATES: EmailState[] = ["code", "draft", "published", "changed"];

/** Email studio library: every customer email, where it is sent, and what sends use today. */
export default function EmailsPage() {
  const t = useT();
  const lang = useLang();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<EmailKind | "">("");
  const [state, setState] = useState<EmailState | "">("");
  const library = useQuery({ queryKey: emailKeys.library, queryFn: emails.library });
  const items = useMemo(() => library.data?.items ?? [], [library.data]);

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const i of items) out[i.state] = (out[i.state] ?? 0) + 1;
    return out;
  }, [items]);

  const shown = items.filter((i) => {
    if (kind && i.kind !== kind) return false;
    if (state && i.state !== state) return false;
    const needle = q.trim().toLowerCase();
    return !needle || i.template_key.includes(needle) || (i.subject ?? "").toLowerCase().includes(needle) || i.used_by.some((u) => u.toLowerCase().includes(needle));
  });

  return (
    <>
      <PageHead
        title={t("استوديو البريد", "Email studio")}
        sub={t(
          "كل رسالة يرسلها النظام للعملاء. التعديل يبدأ مسودة، والإرسال يستخدم النسخة المنشورة فقط.",
          "Every email the system sends to customers. Edits start as a draft; sends use the published version only.",
        )}
      />
      <div className="b2b-toolbar">
        <input
          className="ma-input es-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("ابحث بالمفتاح أو العنوان أو الأتمتة", "Search key, subject or automation")}
          aria-label={t("بحث", "Search")}
        />
        <Seg
          value={kind}
          onChange={(v) => setKind(v === kind ? "" : v)}
          label={t("النوع", "Kind")}
          options={KINDS.map((k) => ({ value: k, label: KIND_LABELS[k][lang] }))}
        />
        <Seg
          value={state}
          onChange={(v) => setState(v === state ? "" : v)}
          label={t("الحالة", "State")}
          options={STATES.map((s) => ({ value: s, label: `${STATE_BADGES[s].label[lang]} · ${counts[s] ?? 0}` }))}
        />
      </div>

      <Card flush>
        {library.isLoading ? <Loading /> : <ErrorAlert error={library.error} />}
        {library.data && !shown.length ? <Empty text={t("لا توجد رسائل مطابقة.", "No matching emails.")} /> : null}
        {shown.length ? (
          <div style={{ overflowX: "auto" }}>
            <table className="ma-table">
              <thead>
                <tr>
                  <th>{t("الرسالة", "Email")}</th>
                  <th>{t("النوع", "Kind")}</th>
                  <th>{t("الحالة", "State")}</th>
                  <th>{t("يُرسل من", "Sent from")}</th>
                  <th>{t("تستخدمها", "Used by")}</th>
                  <th>{t("آخر تعديل", "Last change")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((i) => <Row key={i.template_key} item={i} />)}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>
    </>
  );
}

function Row({ item }: { item: EmailLibraryItem }) {
  const t = useT();
  const lang = useLang();
  const when = item.updated_at ?? item.published_at;
  return (
    <tr>
      <td>
        <Link to={`/emails/${item.template_key}`} className="es-libkey">
          <span dir="auto">{item.subject || t("(بدون عنوان)", "(no subject)")}</span>
          <span className="b2b-mono b2b-muted">{item.template_key}</span>
        </Link>
      </td>
      <td>{KIND_LABELS[item.kind]?.[lang] ?? item.kind}</td>
      <td>
        <Badge def={STATE_BADGES[item.state]} />
        {item.published_version ? <span className="b2b-muted"> v{item.published_version}</span> : null}
      </td>
      <td>{SOURCE_LABELS[item.source][lang]}</td>
      <td className="b2b-muted" title={item.used_by.join("\n")}>
        {item.used_by.length ? (
          <>
            <bdi>{item.used_by[0]}</bdi>
            {item.used_by.length > 1 ? ` +${item.used_by.length - 1}` : null}
          </>
        ) : (
          "—"
        )}
      </td>
      <td className="b2b-muted">
        {when ? formatDateTime(when) : "—"}
        {item.updated_by ? <div className="b2b-mono">{item.updated_by}</div> : null}
      </td>
    </tr>
  );
}
