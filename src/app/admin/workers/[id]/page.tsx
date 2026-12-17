import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { saveWorkerAction, setWorkerActiveAction } from "@/app/actions/workers";
import { adminOptions } from "@/lib/options";
import { BackLink, PageHeader } from "@/components/PortalShell";
import { Chip } from "@/components/StatusChip";
import { SubmitButton } from "@/components/SubmitButton";
import { KeepValuesForm } from "@/components/KeepValuesForm";
import { WorkerFields, workerFormMessages } from "@/components/WorkerFields";
import { JobList } from "@/components/Jobs";

/** One technician: change any detail, switch them off or back on, and see their open jobs. */
export default async function WorkerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; on?: string; off?: string }> }) {
  const { t, fmtDateTime, fmtDate } = await getI18n();
  const { id } = await params;
  const { saved, on, off } = await searchParams;
  const worker = await db.user.findUnique({ where: { id } });
  if (!worker || worker.role !== "WORKER") notFound();
  const [{ subs }, openJobs, doneCount] = await Promise.all([
    adminOptions(),
    db.job.findMany({
      where: { assigneeId: id, status: { not: "COMPLETED" } },
      include: { site: true, unit: true },
      orderBy: [{ scheduledFor: "asc" }, { createdAt: "asc" }],
    }),
    db.job.count({ where: { assigneeId: id, status: "COMPLETED" } }),
  ]);
  const note = saved ? "workers.saved" : on ? "workers.switchedOn" : off ? "workers.switchedOff" : null;
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/admin/workers" label={t("nav.workers")} />
      {note && <p role="status" className="mb-4 rounded-xl bg-done-bg px-4 py-3 text-done-ink">{t(note)}</p>}
      <PageHeader
        title={worker.name}
        sub={[worker.employeeNo, t("workers.since", { date: fmtDate(worker.createdAt) }), t("workers.doneCount", { count: doneCount })].filter(Boolean).join(" · ")}
        action={worker.active ? <Chip kind="COMPLETED" label={t("workers.active")} /> : <Chip kind="LATE" label={t("workers.off")} />}
      />

      <h2 className="h2 mb-3">{t("workers.details")}</h2>
      <KeepValuesForm action={saveWorkerAction} messages={workerFormMessages(t)} submitLabel={t("common.save")} className="card mb-8 grid gap-4 p-6 sm:grid-cols-2">
        <WorkerFields t={t} subs={subs} worker={worker} />
      </KeepValuesForm>

      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="h2">{t("workers.openJobs")} ({openJobs.length})</h2>
        <Link href={`/admin/jobs?worker=${worker.id}`} className="text-sm font-medium text-sage-deep">{t("workers.allJobs")}</Link>
      </div>
      <div className="mb-8">
        <JobList jobs={openJobs} hrefFor={(j) => `/admin/jobs/${j.id}`} t={t} fmt={(d) => fmtDateTime(d)} empty={t("workers.noOpenJobs")} />
      </div>

      <section className="card">
        <h2 className="h2">{worker.active ? t("workers.switchOffTitle") : t("workers.switchOnTitle")}</h2>
        <p className="mt-1 text-sm text-muted">{worker.active ? t("workers.switchOffHint") : t("workers.switchOnHint")}</p>
        <form action={setWorkerActiveAction} className="mt-3">
          <input type="hidden" name="id" value={worker.id} />
          <input type="hidden" name="active" value={worker.active ? "false" : "true"} />
          <SubmitButton className={worker.active ? "btn-secondary btn text-urgent-ink" : "btn-primary btn"}>
            {worker.active ? t("workers.switchOff") : t("workers.switchOn")}
          </SubmitButton>
        </form>
      </section>
    </div>
  );
}
