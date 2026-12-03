import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { autoAssignAllAction } from "@/app/actions/admin";
import { QuickAssignList } from "@/components/QuickAssign";
import { BackLink, PageHeader } from "@/components/PortalShell";
import { SubmitButton } from "@/components/SubmitButton";
import { adminOptions } from "@/lib/options";
import { openJobsByWorker } from "@/lib/workload";

type Search = { assigned?: string; auto?: string; left?: string; error?: string };

/** Jobs with no technician yet: pick one by hand, or let the system pick. */
export default async function AssignJobs({ searchParams }: { searchParams: Promise<Search> }) {
  const { t, fmtDateTime } = await getI18n();
  const { assigned, auto, left, error } = await searchParams;
  const [{ workers }, load, jobs] = await Promise.all([
    adminOptions(),
    openJobsByWorker(),
    db.job.findMany({
      where: { status: { not: "COMPLETED" }, OR: [{ assigneeId: null }, { assignee: { active: false } }] },
      include: { site: true, unit: true },
      orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    }),
  ]);
  return (
    <>
      <BackLink href="/admin" label={t("home.back")} />
      <PageHeader
        title={t("admin.toAssign")}
        sub={`${t("admin.toAssignAuto")} ${t("admin.toAssignSub")}`}
        action={
          jobs.length > 0 && (
            <form action={autoAssignAllAction}>
              <SubmitButton className="btn-primary btn">{t("admin.autoAll")}</SubmitButton>
            </form>
          )
        }
      />
      {assigned && <p role="status" className="mb-4 rounded-xl bg-done-bg px-4 py-3 text-done-ink">{t("admin.assigned")}</p>}
      {auto !== undefined && (
        <p role="status" className="mb-4 rounded-xl bg-done-bg px-4 py-3 text-done-ink">
          {t("admin.autoDone", { count: Number(auto) || 0 })} {Number(left) > 0 && t("admin.autoLeft", { count: Number(left) })}
        </p>
      )}
      {error && <p role="alert" className="mb-4 rounded-xl bg-urgent-bg px-4 py-3 text-urgent-ink">{t(error === "area" ? "admin.areaError" : "admin.noWorkerError")}</p>}
      <QuickAssignList jobs={jobs} workers={workers} load={load} t={t} fmt={(d) => fmtDateTime(d)} back="/admin/jobs/assign" empty={t("admin.allAssigned")} />
    </>
  );
}
