import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { isOverdue } from "@/lib/constants";
import { JobList } from "@/components/Jobs";
import { BackLink, PageHeader } from "@/components/PortalShell";

/** Requests not started within the response time. The owner sees these too. */
export default async function OverdueJobs() {
  const { t, fmtDateTime } = await getI18n();
  const now = new Date();
  const jobs = (
    await db.job.findMany({
      where: { source: "REQUEST", startedAt: null, status: { in: ["NEW", "SCHEDULED"] } },
      include: { site: true, unit: true, assignee: true },
      orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    })
  ).filter((j) => isOverdue(j, now));
  return (
    <>
      <BackLink href="/admin" label={t("home.back")} />
      <PageHeader title={t("admin.overdueTitle")} sub={t("admin.overdueSub")} />
      <JobList jobs={jobs} hrefFor={(j) => `/admin/jobs/${j.id}`} t={t} fmt={(d) => fmtDateTime(d)} empty={t("common.noResults")} />
    </>
  );
}
