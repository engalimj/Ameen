import Link from "next/link";
import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { isOverdue } from "@/lib/constants";
import { JobList } from "@/components/Jobs";
import { QuickAssignList } from "@/components/QuickAssign";
import { adminOptions } from "@/lib/options";
import { openJobsByWorker } from "@/lib/workload";
import { PageHeader } from "@/components/PortalShell";
import { Icon, type IconName } from "@/components/Icon";
import { workerAreas } from "@/lib/areas";
import { formatSAR } from "@/lib/money";
import { billTotal, periodOf } from "@/lib/payments";
import { SubmitButton } from "@/components/SubmitButton";
import { autoAssignAllAction } from "@/app/actions/admin";

/** One number on the home snapshot. Tapping it opens the page behind it. */
function Tile({ href, icon, label, value, sub, tone = "plain" }: { href: string; icon: IconName; label: string; value: string | number; sub?: string; tone?: "plain" | "warn" | "good" }) {
  const toneCls = tone === "warn" ? "text-urgent-ink" : tone === "good" ? "text-done-ink" : "text-slate";
  return (
    <Link href={href} className="card flex flex-col gap-1 p-4 transition-colors hover:bg-sage-tint/40">
      <span className="flex items-center gap-1.5 text-sm text-muted">
        <Icon name={icon} size={16} className="text-sage-deep" />
        {label}
      </span>
      <span className={`text-2xl font-bold ${toneCls}`}>{value}</span>
      {sub && <span className="truncate text-xs text-muted">{sub}</span>}
    </Link>
  );
}

type Search = { assigned?: string; added?: string; auto?: string; left?: string; error?: string };

export default async function AdminHome({ searchParams }: { searchParams: Promise<Search> }) {
  const { t, fmtDateTime, locale } = await getI18n();
  const { assigned, added, auto, left, error } = await searchParams;
  const [{ workers }, load] = await Promise.all([adminOptions(), openJobsByWorker()]);
  const open = await db.job.findMany({
    where: { status: { not: "COMPLETED" } },
    include: { site: true, unit: true, assignee: true },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
  });
  const now = new Date();
  const [lateBills, newLeads, clients, sites, units, occupied, monthBills] = await Promise.all([
    db.bill.count({ where: { status: "DUE", dueDate: { lt: now } } }),
    db.lead.count({ where: { status: "NEW" } }),
    db.client.count(),
    db.site.count(),
    db.unit.count(),
    db.unit.count({ where: { tenants: { some: { active: true, role: "TENANT" } } } }),
    db.bill.findMany({ where: { period: periodOf(now), status: { not: "CANCELLED" } }, select: { status: true, lines: { select: { amount: true } } } }),
  ]);
  const collected = monthBills.filter((b) => b.status === "PAID").reduce((sum, b) => sum + billTotal(b.lines), 0);
  const outstanding = monthBills.filter((b) => b.status === "DUE").reduce((sum, b) => sum + billTotal(b.lines), 0);
  const noArea = workers.filter((w) => !workerAreas(w).length).length;
  const unassigned = open.filter((j) => !j.assigneeId);
  const overdue = open.filter((j) => isOverdue(j, now));
  const approval = open.filter((j) => j.status === "NEEDS_APPROVAL");
  return (
    <>
      <PageHeader
        title={t("admin.title")}
        sub={t("admin.sub")}
        action={<Link href="/admin/jobs/new" className="btn-primary btn">{t("admin.newJob")}</Link>}
      />
      {assigned && <p role="status" className="mb-4 rounded-xl bg-done-bg px-4 py-3 text-done-ink">{t("admin.assigned")}</p>}
      {added && <p role="status" className="mb-4 rounded-xl bg-done-bg px-4 py-3 text-done-ink">{t(added === "worker" ? "admin.workerAdded" : "admin.clientAdded")}</p>}
      {auto !== undefined && (
        <p role="status" className="mb-4 rounded-xl bg-done-bg px-4 py-3 text-done-ink">
          {t("admin.autoDone", { count: Number(auto) || 0 })} {Number(left) > 0 && t("admin.autoLeft", { count: Number(left) })}
        </p>
      )}
      {error && <p role="alert" className="mb-4 rounded-xl bg-urgent-bg px-4 py-3 text-urgent-ink">{t(error === "area" ? "admin.areaError" : "admin.noWorkerError")}</p>}
      <h2 className="sr-only">{t("home.snapshot")}</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <Tile href="/admin/clients" icon="person" label={t("home.clients")} value={clients} />
        <Tile href="/admin/clients" icon="building" label={t("home.sites")} value={sites} />
        <Tile href="/admin/setup" icon="door" label={t("home.units")} value={units} sub={t("home.unitsSub", { count: occupied })} />
        <Tile href="/admin/workers" icon="users" label={t("home.workers")} value={workers.length} sub={noArea ? t("home.workersSub", { count: noArea }) : t("home.workersAllSet")} tone={noArea ? "warn" : "plain"} />
        <Tile href="/admin/jobs" icon="jobs" label={t("home.openJobs")} value={open.length} sub={t("home.openJobsSub", { count: unassigned.length })} tone={unassigned.length ? "warn" : "plain"} />
        <Tile href="/admin/jobs" icon="clock" label={t("client.overdue")} value={overdue.length} tone={overdue.length ? "warn" : "good"} />
        <Tile href="/admin/jobs?status=NEEDS_APPROVAL" icon="check" label={t("client.needsApproval")} value={approval.length} />
        <Tile href="/admin/payments" icon="wallet" label={t("home.collected")} value={formatSAR(collected, locale)} sub={t("home.collectedSub", { amount: formatSAR(outstanding, locale) })} tone="good" />
        <Tile href="/admin/payments" icon="alert" label={t("admin.lateBills")} value={lateBills} tone={lateBills ? "warn" : "good"} />
        <Tile href="/admin/leads" icon="lead" label={t("admin.newLeads")} value={newLeads} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Link href="/admin/clients/new" className="btn-secondary btn min-h-14 justify-center gap-2 text-base">
          <Icon name="plus" size={22} />
          {t("admin.addClient")}
        </Link>
        <Link href="/admin/workers/new" className="btn-secondary btn min-h-14 justify-center gap-2 text-base">
          <Icon name="plus" size={22} />
          {t("admin.addWorker")}
        </Link>
      </div>
      {overdue.length > 0 && (
        <section className="mt-8">
          <h2 className="h2 mb-1">{t("admin.overdueTitle")}</h2>
          <p className="mb-3 text-sm text-muted">{t("admin.overdueSub")}</p>
          <JobList jobs={overdue} hrefFor={(j) => `/admin/jobs/${j.id}`} t={t} fmt={(d) => fmtDateTime(d)} empty="" />
        </section>
      )}
      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="h2 mb-1">{t("admin.toAssign")}</h2>
            <p className="text-sm text-muted">{t("admin.toAssignAuto")} {t("admin.toAssignSub")}</p>
          </div>
          {unassigned.length > 0 && (
            <form action={autoAssignAllAction}>
              <SubmitButton className="btn-primary btn">{t("admin.autoAll")}</SubmitButton>
            </form>
          )}
        </div>
        <QuickAssignList jobs={unassigned} workers={workers} load={load} t={t} fmt={(d) => fmtDateTime(d)} back="/admin" empty={t("admin.allAssigned")} />
      </section>
    </>
  );
}
