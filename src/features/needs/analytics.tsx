import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { SeriesChart } from "@/components/charts/series-chart";
import { Badge, Button, Card, Empty, ErrorAlert, Kpi, Loading } from "@/components/ui/kit";
import { Seg } from "@/features/crm/ui";
import { crm, crmKeys, type NeedsPerson, type NeedsPick } from "@/lib/api/crm";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { NeedsExportButtons } from "./exports";

type Days = "7" | "30" | "90";

/**
 * A needs page in numbers: how often it was opened, how many employees started and sent the form,
 * who they are, every version they sent, and who is emailed on a send.
 */
export function AnalyticsPanel({ hash, onOpen }: { hash: string; onOpen: (pick: NeedsPick) => void }) {
  const t = useT();
  const [days, setDays] = useState<Days>("30");
  const query = useQuery({
    queryKey: crmKeys.needsAnalytics(hash, Number(days)),
    queryFn: () => crm.needsAnalytics(hash, Number(days)),
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
  if (query.isLoading) return <Loading />;
  const a = query.data;
  if (!a) return <ErrorAlert error={query.error} />;

  const opens = a.series.find((s) => s.key === "opens");
  const sentRate = a.totals.started ? Math.round((a.totals.sent / a.totals.started) * 100) : null;
  return (
    <div className="ne-panel">
      <ErrorAlert error={query.error} />
      <div className="b2b-grid b2b-grid--kpis">
        <Kpi
          label={t("مرات فتح الصفحة", "Page opens")}
          icon="eye"
          value={formatNumber(a.opens.total)}
          meta={a.opens.last_at ? t(`آخر فتح ${formatDateTime(a.opens.last_at)}`, `Last ${formatDateTime(a.opens.last_at)}`) : t("لم تُفتح بعد", "Not opened yet")}
        />
        <Kpi label={t("موظفون بدأوا التعبئة", "Employees who started")} icon="users" value={formatNumber(a.totals.started)} />
        <Kpi
          label={t("موظفون أرسلوا النموذج", "Employees who sent")}
          icon="check"
          value={formatNumber(a.totals.sent)}
          meta={sentRate === null ? null : t(`${formatNumber(sentRate)}٪ ممن بدأوا`, `${sentRate}% of those who started`)}
        />
        <Kpi label={t("لم يرسلوا بعد", "Not sent yet")} icon="clock" value={formatNumber(a.totals.not_sent)} />
        <Kpi
          label={t("النسخ المرسلة", "Versions sent")}
          icon="file"
          value={formatNumber(a.totals.versions)}
          meta={a.totals.last_sent_at ? t(`آخرها ${formatDateTime(a.totals.last_sent_at)}`, `Latest ${formatDateTime(a.totals.last_sent_at)}`) : null}
        />
      </div>

      <Card
        title={t("فتح الصفحة يوميًا", "Opens per day")}
        actions={
          <Seg
            label={t("المدة", "Period")}
            value={days}
            onChange={setDays}
            options={[
              { value: "7", label: t("7 أيام", "7 days") },
              { value: "30", label: t("30 يومًا", "30 days") },
              { value: "90", label: t("90 يومًا", "90 days") },
            ]}
          />
        }
      >
        {opens && opens.total ? (
          <SeriesChart days={a.days} series={[opens]} kind="bar" height={220} labelOf={() => t("مرات الفتح", "Opens")} />
        ) : (
          <Empty text={t("لا توجد مرات فتح مسجّلة في هذه المدة.", "No opens recorded in this period.")} />
        )}
        <p className="b2b-muted ne-note na-note">
          {a.opens.daily_since
            ? t(
                `العدد اليومي مسجّل منذ ${formatDate(a.opens.daily_since)}. الإجمالي (${formatNumber(a.opens.total)}) يشمل ما قبل ذلك.`,
                `Daily counts are recorded since ${formatDate(a.opens.daily_since)}. The total (${formatNumber(a.opens.total)}) includes earlier opens.`,
              )
            : t(
                `العدد اليومي يبدأ من أول فتح قادم. الإجمالي (${formatNumber(a.opens.total)}) يشمل كل ما سبق.`,
                `Daily counts start with the next open. The total (${formatNumber(a.opens.total)}) includes everything so far.`,
              )}{" "}
          {t("كل فتح للرابط يُحسب، حتى من الشخص نفسه أو من فريقنا.", "Every open of the link counts, also repeat visits and our own team's.")}
        </p>
      </Card>

      <Card flush title={t("الموظفون وبياناتهم", "Employees and their details")}>
        {a.people.length ? (
          <div className="ma-table-wrap">
            <table className="ma-table">
              <thead>
                <tr>
                  <th>{t("الاسم", "Name")}</th>
                  <th>{t("المسمى الوظيفي", "Job title")}</th>
                  <th>{t("البريد الإلكتروني", "Email")}</th>
                  <th>{t("الجوال", "Phone")}</th>
                  <th>{t("الحالة", "Status")}</th>
                  <th>{t("النسخ", "Versions")}</th>
                  <th>{t("آخر نشاط", "Last activity")}</th>
                </tr>
              </thead>
              <tbody>
                {a.people.map((p) => (
                  <PersonRow key={p.id} person={p} onOpen={onOpen} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text={t("لم يبدأ أحد تعبئة النموذج بعد.", "Nobody has started the form yet.")} />
        )}
      </Card>

      <Card flush title={t("كل النسخ المرسلة", "Every version sent")}>
        {a.versions.length ? (
          <div className="ma-table-wrap">
            <table className="ma-table">
              <thead>
                <tr>
                  <th>{t("المرسل", "Sender")}</th>
                  <th>{t("النسخة", "Version")}</th>
                  <th>{t("أُرسلت", "Sent")}</th>
                  <th>{t("الإكمال", "Complete")}</th>
                  <th>{t("إشعار الفريق", "Team email")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {a.versions.map((v) => (
                  <tr key={v.version_id}>
                    <td>
                      <span className="pg-needs">
                        <strong>{v.name ?? t("بدون اسم", "No name")}</strong>
                        {v.job_title || v.email ? <span className="pg-needs__step b2b-muted">{[v.job_title, v.email].filter(Boolean).join(" · ")}</span> : null}
                      </span>
                    </td>
                    <td className="ma-num">{formatNumber(v.version)}</td>
                    <td>{formatDateTime(v.submitted_at)}</td>
                    <td className="ma-num">{formatNumber(v.progress_pct)}٪</td>
                    <td>
                      <Badge def={v.team_notified ? { label: { ar: "أُرسل", en: "Sent" }, tone: "success" } : { label: { ar: "قيد الإرسال", en: "Pending" }, tone: "neutral" }} />
                    </td>
                    <td>
                      <span className="pg-row-actions">
                        <Button kind="soft" sm icon="eye" label={t("الإجابات", "Answers")} onClick={() => onOpen({ kind: "version", id: v.version_id })} />
                        <NeedsExportButtons hash={hash} pick={{ kind: "version", id: v.version_id }} compact />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text={t("لم تُرسل أي نسخة بعد.", "No version has been sent yet.")} />
        )}
      </Card>

      <Card title={t("من يصله بريد عند كل إرسال", "Who is emailed on every send")}>
        {a.notify.length ? (
          <ul className="na-notify">
            {a.notify.map((email) => (
              <li key={email}><a href={`mailto:${email}`} dir="ltr">{email}</a></li>
            ))}
          </ul>
        ) : (
          <Empty text={t("لا يوجد مستلمون.", "No recipients.")} />
        )}
        <p className="b2b-muted ne-note na-note">
          {t(
            "يصلهم بريد بكل الإجابات فور إرسال أي موظف نسخته، ورابط لهذه الصفحة. المرسل نفسه يصله تأكيد عند نسخته الأولى.",
            "They get an email with every answer as soon as any employee sends a version, with a link to this page. The sender gets a confirmation for their first version.",
          )}
        </p>
      </Card>
    </div>
  );
}

function PersonRow({ person: p, onOpen }: { person: NeedsPerson; onOpen: (pick: NeedsPick) => void }) {
  const t = useT();
  const draft = p.drafts[0];
  return (
    <tr>
      <td><strong>{p.name ?? t("بدون اسم", "No name yet")}</strong></td>
      <td>{p.job_title ?? "—"}</td>
      <td>{p.email ? <a href={`mailto:${p.email}`} dir="ltr">{p.email}</a> : "—"}</td>
      <td>{p.phone ? <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} dir="ltr">{p.phone}</a> : "—"}</td>
      <td>
        <span className="pg-needs">
          {p.versions.length ? (
            <Badge def={{ label: { ar: "أرسل", en: "Sent" }, tone: "success" }} />
          ) : (
            <Badge def={{ label: { ar: "لم يرسل بعد", en: "Not sent yet" }, tone: "info" }} />
          )}
          {draft ? (
            <span className="pg-needs__step b2b-muted">
              {p.versions.length ? t("تعديلات لم تُرسل", "Unsent changes") : t("مسودة", "Draft")} <span className="ma-num">{formatNumber(draft.progress_pct)}٪</span>
              {draft.step ? <> · {t("توقّف عند", "stopped at")} {draft.step.title}</> : null}
            </span>
          ) : null}
        </span>
      </td>
      <td>
        <span className="ne-person__versions">
          {p.versions.map((v) => (
            <button key={v.version_id} type="button" className="ne-version" onClick={() => onOpen({ kind: "version", id: v.version_id })}>
              <strong>{t(`النسخة ${v.version}`, `Version ${v.version}`)}</strong>
              <span>{formatDateTime(v.submitted_at)}</span>
            </button>
          ))}
          {p.drafts.map((d) => (
            <button key={d.response_id} type="button" className="ne-version ne-version--draft" onClick={() => onOpen({ kind: "draft", id: d.response_id })}>
              <strong>{t("لم تُرسل", "Not sent")}</strong>
              <span>{formatDateTime(d.updated_at)}</span>
            </button>
          ))}
        </span>
      </td>
      <td>{formatDateTime(p.last_activity_at)}</td>
    </tr>
  );
}
