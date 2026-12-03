import Link from "next/link";
import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { isOverdue } from "@/lib/constants";
import { updateEmployeeNoAction, updateWorkerAreasAction, updateWorkerSkillsAction } from "@/app/actions/admin";
import { workerSkills } from "@/lib/categories";
import { workerAreas } from "@/lib/areas";
import { AreaCheckboxes, SkillCheckboxes } from "@/components/AreaPicker";
import { SubmitButton } from "@/components/SubmitButton";
import { BackLink, Empty, PageHeader } from "@/components/PortalShell";
import { Chip } from "@/components/StatusChip";

export default async function Workers({ searchParams }: { searchParams: Promise<{ q?: string; error?: string; added?: string }> }) {
  const { t } = await getI18n();
  const { q, error, added } = await searchParams;
  const query = (q ?? "").trim();
  const workers = await db.user.findMany({
    where: {
      role: "WORKER",
      ...(query
        ? { OR: [{ employeeNo: { contains: query.toUpperCase() } }, { name: { contains: query } }, { phone: { contains: query.replace(/^0/, "") } }] }
        : {}),
    },
    include: {
      subcontractor: true,
      assigned: { where: { status: { not: "COMPLETED" } }, select: { status: true, scheduledFor: true, createdAt: true, startedAt: true, source: true } },
    },
    orderBy: [{ employeeNo: "asc" }, { name: "asc" }],
  });
  // Open jobs no technician holds (or held by someone no longer active) never show in the table below.
  const unassigned = await db.job.count({
    where: { status: { in: ["NEW", "SCHEDULED", "IN_PROGRESS"] }, OR: [{ assigneeId: null }, { assignee: { active: false } }] },
  });
  const r = new Date(Date.now() + 3 * 3600_000);
  const endOfToday = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), r.getUTCDate() + 1) - 3 * 3600_000);

  return (
    <>
      <BackLink href="/admin" label={t("home.back")} />
      {added && <p role="status" className="mb-4 rounded-xl bg-done-bg px-4 py-3 text-done-ink">{t("admin.workerAdded")}</p>}
      <PageHeader title={t("nav.workers")} sub={t("workers.sub")} action={<Link href="/admin/workers/new" className="btn-primary btn">{t("admin.addWorker")}</Link>} />
      {unassigned > 0 && (
        <p role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-urgent-bg px-4 py-3 text-urgent-ink">
          <span>{t("workers.unassignedBanner", { count: unassigned })}</span>
          <Link href="/admin/jobs/assign" className="font-semibold underline">{t("workers.unassignedLink")}</Link>
        </p>
      )}
      <form className="mb-4 flex gap-2" role="search">
        <input name="q" defaultValue={query} placeholder={t("workers.searchPh")} className="input max-w-sm" aria-label={t("workers.searchPh")} />
        <button className="btn-secondary btn">{t("workers.search")}</button>
      </form>
      {error && <p role="alert" className="mb-4 rounded-xl bg-urgent-bg px-4 py-3 text-urgent-ink">{t("setup.employeeNoTaken")}</p>}
      {workers.length === 0 ? (
        <Empty text={t("common.noResults")} />
      ) : (
        <div className="card overflow-x-auto p-2">
          <table className="table">
            <thead>
              <tr>
                <th>{t("setup.employeeNo")}</th><th>{t("setup.name")}</th><th>{t("workers.company")}</th><th>{t("workers.areas")}</th><th>{t("workers.skills")}</th>
                <th>{t("workers.today")}</th><th>{t("workers.open")}</th><th>{t("client.needsApproval")}</th><th></th>
              </tr>
            </thead>
            <tbody>
              {workers.map((w) => {
                const open = w.assigned.filter((j) => j.status !== "NEEDS_APPROVAL");
                const today = open.filter((j) => !j.scheduledFor || j.scheduledFor < endOfToday).length;
                const waiting = w.assigned.length - open.length;
                const late = w.assigned.filter((j) => isOverdue(j)).length;
                const areas = workerAreas(w);
                const skills = workerSkills(w);
                return (
                  <tr key={w.id}>
                    <td>
                      <form action={updateEmployeeNoAction} className="flex gap-1">
                        <input type="hidden" name="id" value={w.id} />
                        <input name="employeeNo" defaultValue={w.employeeNo ?? ""} placeholder="AM-…" dir="ltr" className="input min-h-9 w-28 text-sm" aria-label={t("setup.employeeNo")} />
                        <button className="btn-quiet btn min-h-9 px-2 text-xs">{t("common.save")}</button>
                      </form>
                    </td>
                    <td>
                      <p className="font-medium">{w.name}</p>
                      <p className="text-xs text-muted" dir="ltr">{w.phone.replace("+966", "0")}</p>
                    </td>
                    <td className="text-muted">{w.subcontractor?.name ?? "—"}</td>
                    <td className="min-w-40">
                      {areas.length ? (
                        <p>{areas.map((a) => t(`area.${a}`)).join("، ")}</p>
                      ) : (
                        <p className="text-urgent-ink">{t("workers.noAreas")}</p>
                      )}
                      <details>
                        <summary className="cursor-pointer text-xs text-sage-deep">{t("workers.editAreas")}</summary>
                        <form action={updateWorkerAreasAction} className="mt-2 flex w-72 flex-col gap-2">
                          <input type="hidden" name="id" value={w.id} />
                          <AreaCheckboxes t={t} selected={areas} />
                          <SubmitButton className="btn-secondary btn min-h-9 text-sm">{t("common.save")}</SubmitButton>
                        </form>
                      </details>
                    </td>
                    <td className="min-w-40">
                      {skills.length ? <p>{skills.map((c) => t(`category.${c}`)).join("، ")}</p> : <p className="text-muted">{t("workers.noSkills")}</p>}
                      <details>
                        <summary className="cursor-pointer text-xs text-sage-deep">{t("workers.editSkills")}</summary>
                        <form action={updateWorkerSkillsAction} className="mt-2 flex w-72 flex-col gap-2">
                          <input type="hidden" name="id" value={w.id} />
                          <SkillCheckboxes t={t} selected={skills} />
                          <SubmitButton className="btn-secondary btn min-h-9 text-sm">{t("common.save")}</SubmitButton>
                        </form>
                      </details>
                    </td>
                    <td className="font-semibold">{today}</td>
                    <td>
                      {open.length} {late > 0 && <Chip kind="OVERDUE" label={t("status.OVERDUE")} />}
                    </td>
                    <td>{waiting}</td>
                    <td><Link href={`/admin/jobs?worker=${w.id}`} className="text-sm font-medium text-sage-deep">{t("workers.viewJobs")}</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
