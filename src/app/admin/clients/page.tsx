import Link from "next/link";
import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { siteArea } from "@/lib/areas";
import { BackLink, Empty, PageHeader } from "@/components/PortalShell";
import { Icon } from "@/components/Icon";

type Search = { added?: string; deleted?: string; archived?: string; show?: string };

export default async function Clients({ searchParams }: { searchParams: Promise<Search> }) {
  const { t, fmtDate } = await getI18n();
  const sp = await searchParams;
  const showArchived = sp.show === "archived";
  const [clients, archivedCount] = await Promise.all([
    db.client.findMany({
      where: { archivedAt: showArchived ? { not: null } : null },
      include: {
        users: { where: { role: "CLIENT", active: true }, orderBy: { name: "asc" } },
        sites: {
          orderBy: { name: "asc" },
          include: {
            units: { select: { id: true, tenants: { where: { active: true, role: "TENANT" }, select: { id: true } } } },
            _count: { select: { jobs: { where: { status: { not: "COMPLETED" } } } } },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    db.client.count({ where: { archivedAt: { not: null } } }),
  ]);
  const flash = sp.added ? "admin.clientAdded" : sp.deleted ? "clients.deleted" : sp.archived ? "clients.archivedMsg" : null;

  return (
    <>
      <BackLink href={showArchived ? "/admin/clients" : "/admin"} label={showArchived ? t("nav.clients") : t("home.back")} />
      {flash && <p role="status" className="mb-4 rounded-xl bg-done-bg px-4 py-3 text-done-ink">{t(flash as never)}</p>}
      <PageHeader
        title={showArchived ? t("clients.archived") : t("nav.clients")}
        sub={showArchived ? undefined : t("clients.sub")}
        action={!showArchived && <Link href="/admin/clients/new" className="btn-primary btn w-full sm:w-auto">{t("admin.addClient")}</Link>}
      />
      {clients.length === 0 ? (
        <Empty text={t("clients.none")} />
      ) : (
        <ul className="flex flex-col gap-3">
          {clients.map((c) => {
            const units = c.sites.reduce((s, x) => s + x.units.length, 0);
            const open = c.sites.reduce((s, x) => s + x._count.jobs, 0);
            return (
              <li key={c.id} className="card min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="h2 min-w-0 break-words [overflow-wrap:anywhere]" dir="auto">{c.name}</h2>
                  <Link href={`/admin/clients/${c.id}`} className="btn-secondary btn min-h-9 shrink-0 gap-1 px-3 text-sm">
                    <Icon name="sliders" size={16} />
                    {t("clients.edit")}
                  </Link>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {t("clients.contract")}: <bdi>{fmtDate(c.contractStart)}</bdi> – <bdi>{fmtDate(c.contractEnd)}</bdi>
                </p>
                <div className="mt-1 text-sm text-muted">
                  <span>{t("clients.contact")}: </span>
                  {c.users.length ? (
                    <ul className="inline">
                      {c.users.map((u) => (
                        <li key={u.id} className="flex flex-wrap gap-x-2">
                          <span className="min-w-0 break-words font-medium text-slate [overflow-wrap:anywhere]" dir="auto">{u.name}</span>
                          <a href={`tel:${u.phone}`} dir="ltr" className="text-sage-deep">{u.phone.replace("+966", "0")}</a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    t("clients.noContact")
                  )}
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-ivory p-2 text-center">
                  <div><dt className="text-xs text-muted">{t("clients.sites")}</dt><dd className="text-lg font-bold">{c.sites.length}</dd></div>
                  <div><dt className="text-xs text-muted">{t("clients.units")}</dt><dd className="text-lg font-bold">{units}</dd></div>
                  <div><dt className="text-xs text-muted">{t("clients.open")}</dt><dd className={`text-lg font-bold ${open ? "text-urgent-ink" : ""}`}>{open}</dd></div>
                </dl>
                {c.sites.length ? (
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {c.sites.map((s) => {
                      const area = siteArea(s);
                      const occupied = s.units.filter((u) => u.tenants.length).length;
                      return (
                        <li key={s.id} className="flex min-w-0 items-start justify-between gap-2 rounded-xl border border-ivory px-3 py-2 text-sm">
                          <div className="min-w-0">
                            <p className="break-words font-medium [overflow-wrap:anywhere]" dir="auto">{s.name}</p>
                            <p className="text-muted">
                              {area ? t(`area.${area}`) : <span className="text-urgent-ink">{t("admin.noArea")}</span>} · {t("home.unitsSub", { count: occupied })} / {s.units.length}
                            </p>
                          </div>
                          {s._count.jobs > 0 && <span className="shrink-0 whitespace-nowrap text-xs text-muted">{t("workers.openShort", { count: s._count.jobs })}</span>}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-muted">{t("clients.noSites")}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!showArchived && archivedCount > 0 && (
        <Link href="/admin/clients?show=archived" className="mt-4 inline-block text-sm font-medium text-sage-deep">
          {t("clients.archived")} ({archivedCount})
        </Link>
      )}
    </>
  );
}
