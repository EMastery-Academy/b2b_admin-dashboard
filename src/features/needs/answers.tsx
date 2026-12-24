import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { Badge, Button, Card, Empty, ErrorAlert, Loading } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { Seg } from "@/features/crm/ui";
import { crm, crmKeys, type NeedsPerson, type NeedsPick } from "@/lib/api/crm";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { NeedsExportButtons } from "./exports";

type Show = "all" | "changed" | "missing";

/** Who filled the form at the company, every version each of them sent, and one version in full. */
export function AnswersPanel({ hash, initial = null }: { hash: string; initial?: NeedsPick | null }) {
  const t = useT();
  /** null = the latest version (the server's choice), and it keeps following new ones. */
  const [pick, setPick] = useState<NeedsPick | null>(initial);
  const [wanted, setShow] = useState<Show>("all");
  const query = useQuery({
    queryKey: crmKeys.needsAnswers(hash, pick),
    queryFn: () => crm.needsAnswers(hash, pick),
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
  });
  if (query.isLoading) return <Loading />;
  const a = query.data;
  if (!a) return <ErrorAlert error={query.error} />;

  const selected = a.selected;
  const draft = selected?.kind === "draft";
  const current: NeedsPick | null = selected ? { kind: selected.kind, id: selected.id } : null;
  const items = a.sections.flatMap((s) => s.items);
  const changed = items.filter((i) => i.changed).length;
  const missing = items.filter((i) => i.value === null).length;
  const show: Show = (wanted === "changed" && !selected?.compared_to) || (wanted === "missing" && !missing) ? "all" : wanted;
  const visible = (i: (typeof items)[number]) => show === "all" || (show === "changed" ? i.changed : i.value === null);

  if (!selected)
    return (
      <Card title={t("إجابات الشركة", "The company's answers")} actions={<NeedsExportButtons hash={hash} />}>
        <Empty text={t("لم يبدأ أحد التعبئة بعد. التحميل يعطيكم النموذج فارغًا.", "Nobody has started yet. The downloads give you the blank form.")} />
      </Card>
    );

  return (
    <div className="ne-panel">
      <Card
        title={t("من عبّأ النموذج", "Who filled the form")}
        actions={
          <span className="b2b-muted">
            {t("أشخاص", "People")} <span className="ma-num">{formatNumber(a.totals.people)}</span> · {t("نسخ مرسلة", "Versions sent")}{" "}
            <span className="ma-num">{formatNumber(a.totals.versions)}</span> · {t("لم تُرسل", "Not sent")} <span className="ma-num">{formatNumber(a.totals.drafts)}</span>
          </span>
        }
      >
        <ul className="ne-people">
          {a.people.map((p) => (
            <Person key={p.id} person={p} current={current} onPick={setPick} />
          ))}
        </ul>
      </Card>

      <Card
        title={
          draft
            ? t(`مسودة ${a.respondent_name ?? "بدون اسم"} (لم تُرسل)`, `${a.respondent_name ?? "Unnamed"}'s draft (not sent)`)
            : t(`النسخة ${selected.version} · ${a.respondent_name ?? ""}`, `Version ${selected.version} · ${a.respondent_name ?? ""}`)
        }
        actions={
          <span className="ne-actions">
            <NeedsExportButtons key={selected.id} hash={hash} pick={current} />
          </span>
        }
      >
        <ErrorAlert error={query.error} />
        <dl className="ne-sender">
          <div><dt>{t("الاسم", "Name")}</dt><dd>{a.respondent_name ?? "—"}</dd></div>
          <div><dt>{t("المسمى الوظيفي", "Job title")}</dt><dd>{a.respondent_job_title ?? "—"}</dd></div>
          <div><dt>{t("البريد الإلكتروني", "Email")}</dt><dd>{a.respondent_email ? <a href={`mailto:${a.respondent_email}`} dir="ltr">{a.respondent_email}</a> : "—"}</dd></div>
          <div><dt>{t("الجوال", "Phone")}</dt><dd>{a.respondent_phone ? <a href={`tel:${a.respondent_phone.replace(/[^\d+]/g, "")}`} dir="ltr">{a.respondent_phone}</a> : "—"}</dd></div>
          <div><dt>{draft ? t("آخر حفظ", "Last saved") : t("أُرسلت", "Sent")}</dt><dd>{formatDateTime((draft ? a.updated_at : a.submitted_at) ?? "")}</dd></div>
          <div><dt>{t("الإكمال", "Complete")}</dt><dd className="ma-num">{formatNumber(a.progress_pct)}٪</dd></div>
        </dl>
        {draft && a.step ? (
          <p className="ne-stopped">
            {t("توقّف عند", "Stopped at")} <strong>{a.step.title}</strong>{" "}
            <span className="ma-num b2b-muted">({t(`الخطوة ${formatNumber(a.step.index)} من ${formatNumber(a.step.total)}`, `step ${a.step.index} of ${a.step.total}`)})</span>
          </p>
        ) : null}

        {selected.compared_to || missing ? (
          <div className="pg-filter">
            <Seg
              label={t("عرض الإجابات", "Show answers")}
              value={show}
              onChange={setShow}
              options={[
                { value: "all", label: t("كل الإجابات", "All answers") },
                ...(selected.compared_to ? [{ value: "changed" as const, label: `${t(`تغيّر عن النسخة ${selected.compared_to}`, `Changed since version ${selected.compared_to}`)} · ${formatNumber(changed)}` }] : []),
                ...(missing ? [{ value: "missing" as const, label: `${t("بلا إجابة", "Not answered")} · ${formatNumber(missing)}` }] : []),
              ]}
            />
          </div>
        ) : null}

        {a.sections.map((block) => {
          const rows = block.items.filter(visible);
          if (!rows.length) return null;
          return (
            <section key={block.step_id} className="ne-answers">
              <h3 className="ne-h">
                <span className="nf-step__no">{block.section}</span> {block.title}
                <span className="ma-num b2b-muted ne-h__count">{formatNumber(block.answered)}/{formatNumber(block.total)}</span>
              </h3>
              <dl>
                {rows.map((item) => (
                  <div key={item.id} className={item.changed ? "is-changed" : undefined}>
                    <dt>{item.code ? <span className="ma-num">{item.code} </span> : null}{item.label}</dt>
                    <dd>
                      {item.value ?? <span className="b2b-muted">{t("بلا إجابة", "Not answered")}</span>}
                      {item.changed ? <small>{t("كانت:", "Was:")} {item.previous ?? t("بلا إجابة", "not answered")}</small> : null}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}
        {show === "changed" && !changed ? <Empty text={t("لا فرق عن النسخة السابقة.", "No difference from the version before.")} /> : null}
      </Card>
    </div>
  );
}

function Person({ person: p, current, onPick }: { person: NeedsPerson; current: NeedsPick | null; onPick: (pick: NeedsPick) => void }) {
  const t = useT();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(p.personal_url ?? "");
      toast.success(t("نُسخ الرابط الخاص", "Personal link copied"), t("يفتح إجابات هذا الشخص وحده: أرسله له فقط.", "It opens this person's own answers: send it only to them."));
    } catch {
      window.prompt(t("انسخ الرابط", "Copy the link"), p.personal_url ?? "");
    }
  };
  return (
    <li className="ne-person">
      <div className="ne-person__who">
        <strong>{p.name ?? t("بدون اسم", "No name yet")}</strong>
        <span className="b2b-muted">
          {[p.job_title, p.email, p.phone].filter(Boolean).map((v, i) => (
            <span key={i}>{i ? " · " : ""}<bdi>{v}</bdi></span>
          ))}
        </span>
      </div>
      <div className="ne-person__versions" role="group" aria-label={t("النسخ", "Versions")}>
        {p.versions.map((v) => (
          <button key={v.version_id} type="button" className="ne-version" aria-pressed={current?.id === v.version_id} onClick={() => onPick({ kind: "version", id: v.version_id })}>
            <strong>{t(`النسخة ${v.version}`, `Version ${v.version}`)}</strong>
            <span>{formatDateTime(v.submitted_at)}</span>
          </button>
        ))}
        {p.drafts.map((d) => (
          <button key={d.response_id} type="button" className="ne-version ne-version--draft" aria-pressed={current?.id === d.response_id} onClick={() => onPick({ kind: "draft", id: d.response_id })}>
            <strong>{t("لم تُرسل", "Not sent")} · <span className="ma-num">{formatNumber(d.progress_pct)}٪</span></strong>
            <span>{formatDateTime(d.updated_at)}</span>
          </button>
        ))}
      </div>
      {p.versions.length ? null : <Badge def={{ label: { ar: "لم يرسل بعد", en: "Nothing sent yet" }, tone: "info" }} />}
      {p.personal_url ? <Button kind="ghost" sm icon="link" label={t("نسخ رابطه الخاص", "Copy personal link")} onClick={() => void copy()} /> : null}
    </li>
  );
}
