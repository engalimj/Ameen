import Link from "next/link";
import { db } from "@/lib/db";
import { assignWaitingJobs, autoApproveStale } from "@/lib/jobs";
import { getI18n } from "@/i18n";
import { isOverdue } from "@/lib/constants";
import { adminOptions } from "@/lib/options";
import { PageHeader } from "@/components/PortalShell";
import { Icon, type IconName } from "@/components/Icon";
import { workerAreas } from "@/lib/areas";
import { formatSAR } from "@/lib/money";
import { billTotal, periodOf } from "@/lib/payments";
import { todayBoard } from "@/lib/today";

function monthRange(now: Date) {
  // Riyadh is UTC+3 all year
  const r = new Date(now.getTime() + 3 * 3600_000);
  return { start: new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), 1) - 3 * 3600_000) };
}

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

export default async function AdminHome() {
  const { t, locale } = await getI18n();
  // The daily job also does this; running it here keeps the deadline exact between runs.
  await autoApproveStale();
  // Same for jobs still waiting for a technician: hand them out before showing the numbers.
  await assignWaitingJobs(null);
  const { workers } = await adminOptions();
  const open = await db.job.findMany({
    where: { status: { not: "COMPLETED" } },
    select: { status: true, assigneeId: true, createdAt: true, startedAt: true, source: true },
  });
  const now = new Date();
  const { start: monthStart } = monthRange(now);
  const [today, doneMonth, lateBills, newLeads, clients, sites, units, occupied, monthBills] = await Promise.all([
    todayBoard(now),
    db.job.count({ where: { status: "COMPLETED", approvedAt: { gte: monthStart } } }),
    db.bill.count({ where: { status: "DUE", dueDate: { lt: now } } }),
    db.lead.count({ where: { status: "NEW" } }),
    db.client.count({ where: { archivedAt: null } }),
    db.site.count({ where: { client: { archivedAt: null } } }),
    db.unit.count({ where: { site: { client: { archivedAt: null } } } }),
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
      <h2 className="sr-only">{t("home.snapshot")}</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        <Tile
          href="/admin/jobs/today"
          icon="calendar"
          label={t("home.today")}
          value={today.jobs.length}
          sub={t("home.todaySub", { done: today.done.length, total: today.jobs.length, late: today.late.length })}
          tone={today.late.length ? "warn" : "plain"}
        />
        <Tile href="/admin/clients" icon="helpers" label={t("home.clients")} value={clients} />
        <Tile href="/admin/clients" icon="building" label={t("home.sites")} value={sites} />
        <Tile href="/admin/setup#units" icon="door" label={t("home.units")} value={units} sub={t("home.unitsSub", { count: occupied })} />
        <Tile href="/admin/workers" icon="users" label={t("home.workers")} value={workers.length} sub={noArea ? t("home.workersSub", { count: noArea }) : t("home.workersAllSet")} tone={noArea ? "warn" : "plain"} />
        <Tile href="/admin/jobs?status=OPEN" icon="jobs" label={t("home.openJobs")} value={open.length} />
        <Tile href="/admin/jobs/assign" icon="person" label={t("admin.unassigned")} value={unassigned.length} sub={t("home.autoSub")} tone={unassigned.length ? "warn" : "good"} />
        <Tile href="/admin/jobs/overdue" icon="clock" label={t("client.overdue")} value={overdue.length} tone={overdue.length ? "warn" : "good"} />
        <Tile href="/admin/jobs?status=NEEDS_APPROVAL" icon="check" label={t("admin.waitingOwner")} value={approval.length} />
        <Tile href="/admin/jobs?status=COMPLETED" icon="star" label={t("home.doneMonth")} value={doneMonth} tone="good" />
        <Tile href="/admin/payments" icon="wallet" label={t("home.collected")} value={formatSAR(collected, locale)} sub={t("home.collectedSub", { amount: formatSAR(outstanding, locale) })} tone="good" />
        <Tile href="/admin/payments" icon="alert" label={t("admin.lateBills")} value={lateBills} tone={lateBills ? "warn" : "good"} />
        <Tile href="/admin/leads" icon="lead" label={t("admin.newLeads")} value={newLeads} />
      </div>
    </>
  );
}
