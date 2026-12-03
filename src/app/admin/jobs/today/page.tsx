import Link from "next/link";
import { getI18n } from "@/i18n";
import { JobList, eventNote } from "@/components/Jobs";
import { BackLink, PageHeader } from "@/components/PortalShell";
import { isLate, todayBoard } from "@/lib/today";
import { workerLabel } from "@/lib/options";

/**
 * The supervisor's daily board: every job for today, who holds it, what is late,
 * what is done, and a log of everything that happened today.
 */
export default async function TodayBoard() {
  const { t, fmtDate, fmtDateTime } = await getI18n();
  const now = new Date();
  const b = await todayBoard(now);
  const late = (j: Parameters<typeof isLate>[0]) => isLate(j, now);
  const time = (d: Date) => fmtDateTime(d);
  const counts: { label: string; value: number; tone: string; href?: string }[] = [
    { label: t("today.total"), value: b.jobs.length, tone: "text-slate" },
    { label: t("today.done"), value: b.done.length, tone: "text-done-ink" },
    { label: t("today.inProgress"), value: b.inProgress.length, tone: "text-slate" },
    { label: t("today.notStarted"), value: b.notStarted.length, tone: "text-slate" },
    { label: t("today.late"), value: b.late.length, tone: b.late.length ? "text-urgent-ink" : "text-done-ink", href: "#late" },
    { label: t("today.waiting"), value: b.waiting.length, tone: b.waiting.length ? "text-urgent-ink" : "text-done-ink", href: "/admin/jobs/assign" },
  ];
  return (
    <>
      <BackLink href="/admin" label={t("home.back")} />
      <PageHeader title={t("today.title")} sub={`${fmtDate(now)} · ${t("today.sub")}`} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {counts.map((c) => {
          const body = (
            <>
              <span className="text-sm text-muted">{c.label}</span>
              <span className={`text-2xl font-bold ${c.tone}`}>{c.value}</span>
            </>
          );
          return c.href && c.value > 0 ? (
            <Link key={c.label} href={c.href} className="card flex flex-col gap-1 p-4 transition-colors hover:bg-sage-tint/40">{body}</Link>
          ) : (
            <div key={c.label} className="card flex flex-col gap-1 p-4">{body}</div>
          );
        })}
      </div>

      {b.late.length > 0 && (
        <section id="late" className="mb-8">
          <h2 className="h2 mb-3 text-urgent-ink">{t("today.late")}</h2>
          <JobList jobs={b.late} hrefFor={(j) => `/admin/jobs/${j.id}`} t={t} fmt={time} empty="" isLate={late} />
        </section>
      )}

      {b.waiting.length > 0 && (
        <section className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="h2">{t("today.waiting")}</h2>
            <Link href="/admin/jobs/assign" className="btn-primary btn min-h-9 text-sm">{t("today.assignNow")}</Link>
          </div>
          <JobList jobs={b.waiting} hrefFor={(j) => `/admin/jobs/${j.id}`} t={t} fmt={time} empty="" isLate={late} />
        </section>
      )}

      <section className="mb-8">
        <h2 className="h2 mb-3">{t("today.byWorker")}</h2>
        <div className="flex flex-col gap-5">
          {b.byWorker.map(({ worker, jobs, done }) => (
            <div key={worker.id}>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <Link href={`/admin/jobs?worker=${worker.id}`} className="font-semibold text-sage-deep">{workerLabel(worker)}</Link>
                <span className="text-sm text-muted">
                  {jobs.length ? t("today.workerCount", { done, total: jobs.length }) : t("today.noJobs")}
                </span>
              </div>
              {jobs.length > 0 && <JobList jobs={jobs} hrefFor={(j) => `/admin/jobs/${j.id}`} t={t} fmt={time} empty="" isLate={late} />}
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="h2">{t("today.log")}</h2>
        {b.log.length === 0 ? (
          <p className="mt-3 text-muted">{t("today.logEmpty")}</p>
        ) : (
          <ol className="mt-3 flex flex-col gap-3 border-s-2 border-sand ps-4">
            {b.log.map((e) => (
              <li key={e.id} className="text-sm">
                <p>
                  <Link href={`/admin/jobs/${e.job.id}`} className="text-sage-deep"><bdi dir="ltr">#{e.job.number}</bdi> {e.job.title}</Link>
                </p>
                <p className="font-medium">
                  {t(`event.${e.action}` as never)} · {e.actorName ?? t("today.system")}
                </p>
                {e.note && <p className="text-muted">{eventNote(e, t)}</p>}
                <time className="text-xs text-muted">{fmtDateTime(e.createdAt)}</time>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
