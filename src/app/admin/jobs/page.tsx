import Link from "next/link";
import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { JOB_STATUSES } from "@/lib/constants";
import { JobList } from "@/components/Jobs";
import { BackLink, PageHeader } from "@/components/PortalShell";
import { StatusFilter } from "@/components/StatusFilter";

export default async function AdminJobs({ searchParams }: { searchParams: Promise<{ status?: string; worker?: string }> }) {
  const { t, fmtDateTime } = await getI18n();
  const { status, worker } = await searchParams;
  const valid = JOB_STATUSES.includes(status as never) || status === "OPEN" ? status : undefined;
  const workerUser = worker ? await db.user.findUnique({ where: { id: worker } }) : null;
  const jobs = await db.job.findMany({
    where: { ...(valid === "OPEN" ? { status: { not: "COMPLETED" } } : valid ? { status: valid } : {}), ...(workerUser ? { assigneeId: workerUser.id } : {}) },
    include: { site: true, unit: true, assignee: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return (
    <>
      <BackLink href="/admin" label={t("home.back")} />
      <PageHeader title={workerUser ? `${t("nav.jobs")} · ${[workerUser.employeeNo, workerUser.name].filter(Boolean).join(" · ")}` : t("nav.jobs")} action={
          <div className="flex gap-2">
            <Link href="/admin/jobs/today" className="btn-quiet btn">{t("today.title")}</Link>
            <Link href="/admin/jobs/new" className="btn-primary btn">{t("admin.newJob")}</Link>
          </div>
        }
      />
      <StatusFilter base={workerUser ? `/admin/jobs?worker=${workerUser.id}` : "/admin/jobs"} current={valid} t={t} withOpen />
      <JobList jobs={jobs} hrefFor={(j) => `/admin/jobs/${j.id}`} t={t} fmt={(d) => fmtDateTime(d)} empty={t("common.noResults")} />
    </>
  );
}
