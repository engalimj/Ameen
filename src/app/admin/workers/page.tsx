import Link from "next/link";
import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { isOverdue } from "@/lib/constants";
import { workerSkills } from "@/lib/categories";
import { workerAreas } from "@/lib/areas";
import { riyadhDayRange } from "@/lib/workload";
import { LOCALES, isLocale } from "@/i18n/config";
import { BackLink, Empty, PageHeader } from "@/components/PortalShell";
import { Chip } from "@/components/StatusChip";

type Search = { q?: string; show?: string; added?: string; reactivated?: string };

/**
 * Every technician, with or without jobs: who they are, how to reach them,
 * where and what they work on, and their workload. Tap one to change their
 * details or switch them off.
 */
export default async function Workers({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await getI18n();
  const { q, show, added, reactivated } = await searchParams;
  const query = (q ?? "").trim();
  const showOff = show === "off";
  const search = query
    ? { OR: [{ employeeNo: { contains: query.toUpperCase() } }, { name: { contains: query } }, { phone: { contains: query.replace(/^0/, "") } }] }
    : {};
  const [workers, activeCount, offCount, unassigned] = await Promise.all([
    db.user.findMany({
      where: { role: "WORKER", active: !showOff, ...search },
      include: {
        subcontractor: true,
        assigned: { where: { status: { not: "COMPLETED" } }, select: { status: true, scheduledFor: true, createdAt: true, startedAt: true, source: true } },
      },
      orderBy: [{ employeeNo: "asc" }, { name: "asc" }],
    }),
    db.user.count({ where: { role: "WORKER", active: true } }),
    db.user.count({ where: { role: "WORKER", active: false } }),
    // Open jobs no technician holds (or held by one who was switched off) show for nobody below.
    db.job.count({ where: { status: { in: ["NEW", "SCHEDULED", "IN_PROGRESS"] }, OR: [{ assigneeId: null }, { assignee: { active: false } }] } }),
  ]);
  const { end: endOfToday } = riyadhDayRange(new Date());
  const justAdded = added ?? reactivated;
  const tab = (key: "on" | "off", label: string, count: number) => (
    <Link
      href={key === "off" ? "/admin/workers?show=off" : "/admin/workers"}
      aria-current={(key === "off") === showOff ? "page" : undefined}
      className="btn min-h-9 rounded-full px-4 text-sm aria-[current=page]:bg-sage-deep aria-[current=page]:text-white"
    >
      {label} ({count})
    </Link>
  );

  return (
    <>
      <BackLink href="/admin" label={t("home.back")} />
      {justAdded && (
        <p role="status" className="mb-4 rounded-xl bg-done-bg px-4 py-3 text-done-ink">
          {t(reactivated ? "workers.reactivated" : "admin.workerAdded")}
        </p>
      )}
      <PageHeader title={t("nav.workers")} sub={t("workers.sub")} action={<Link href="/admin/workers/new" className="btn-primary btn">+ {t("admin.addWorker")}</Link>} />
      {unassigned > 0 && (
        <p role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-urgent-bg px-4 py-3 text-urgent-ink">
          <span>{t("workers.unassignedBanner", { count: unassigned })}</span>
          <Link href="/admin/jobs/assign" className="font-semibold underline">{t("workers.unassignedLink")}</Link>
        </p>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {tab("on", t("workers.tabActive"), activeCount)}
        {tab("off", t("workers.tabOff"), offCount)}
        <form className="ms-auto flex w-full gap-2 sm:w-auto" role="search">
          {showOff && <input type="hidden" name="show" value="off" />}
          <input name="q" defaultValue={query} placeholder={t("workers.searchPh")} className="input min-h-10 sm:w-72" aria-label={t("workers.searchPh")} />
          <button className="btn-secondary btn min-h-10">{t("workers.search")}</button>
        </form>
      </div>
      {workers.length === 0 ? (
        <Empty text={query ? t("common.noResults") : showOff ? t("workers.noneOff") : t("workers.none")} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {workers.map((w) => {
            const open = w.assigned.filter((j) => j.status !== "NEEDS_APPROVAL");
            const today = open.filter((j) => !j.scheduledFor || j.scheduledFor < endOfToday).length;
            const waiting = w.assigned.length - open.length;
            const late = w.assigned.filter((j) => isOverdue(j)).length;
            const areas = workerAreas(w);
            const skills = workerSkills(w);
            const phone = w.phone.replace("+966", "0");
            const rows: [string, React.ReactNode][] = [
              [t("login.phone"), <a key="p" href={`tel:${w.phone}`} dir="ltr" className="text-sage-deep">{phone}</a>],
              [t("workers.company"), w.subcontractor?.name ?? "—"],
              [t("workers.areas"), areas.length ? areas.map((a) => t(`area.${a}`)).join("، ") : <span key="a" className="text-urgent-ink">{t("workers.areaNotSet")}</span>],
              [t("workers.skills"), skills.length ? skills.map((c) => t(`category.${c}`)).join("، ") : <span key="s" className="text-muted">{t("workers.skillsNotSet")}</span>],
              [t("setup.language"), isLocale(w.locale) ? LOCALES[w.locale].label : w.locale],
            ];
            return (
              <li key={w.id} className={`card flex flex-col gap-3 ${w.id === justAdded ? "ring-2 ring-sage-deep" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-lg font-semibold">{w.name}</p>
                    <p className="text-sm text-muted" dir="ltr">{w.employeeNo ?? t("workers.noEmployeeNo")}</p>
                  </div>
                  {w.active ? <Chip kind="COMPLETED" label={t("workers.active")} /> : <Chip kind="LATE" label={t("workers.off")} />}
                </div>
                <dl className="grid gap-1 text-sm">
                  {rows.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 border-b border-ivory py-1">
                      <dt className="shrink-0 text-muted">{k}</dt>
                      <dd className="text-end">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-ivory px-2 py-2"><p className="text-xl font-bold">{today}</p><p className="text-xs text-muted">{t("workers.today")}</p></div>
                  <div className="rounded-xl bg-ivory px-2 py-2"><p className={`text-xl font-bold ${late ? "text-urgent-ink" : ""}`}>{open.length}</p><p className="text-xs text-muted">{late ? `${t("workers.open")} · ${t("workers.lateCount", { count: late })}` : t("workers.open")}</p></div>
                  <div className="rounded-xl bg-ivory px-2 py-2"><p className="text-xl font-bold">{waiting}</p><p className="text-xs text-muted">{t("client.needsApproval")}</p></div>
                </div>
                <div className="mt-auto flex gap-2">
                  <Link href={`/admin/workers/${w.id}`} className="btn-secondary btn min-h-10 flex-1 text-sm">{t("workers.manage")}</Link>
                  <Link href={`/admin/jobs?worker=${w.id}`} className="btn-quiet btn min-h-10 flex-1 text-sm text-sage-deep">{t("workers.viewJobs")}</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
