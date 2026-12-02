import Link from "next/link";
import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { siteArea } from "@/lib/areas";
import { BackLink, Empty, PageHeader } from "@/components/PortalShell";

export default async function Clients({ searchParams }: { searchParams: Promise<{ added?: string }> }) {
  const { t, fmtDate } = await getI18n();
  const { added } = await searchParams;
  const clients = await db.client.findMany({
    include: {
      users: { where: { role: "CLIENT" }, orderBy: { name: "asc" } },
      sites: {
        orderBy: { name: "asc" },
        include: {
          units: { select: { id: true, tenants: { where: { active: true, role: "TENANT" }, select: { id: true } } } },
          _count: { select: { jobs: { where: { status: { not: "COMPLETED" } } } } },
        },
      },
    },
    orderBy: { name: "asc" },
  });
  return (
    <>
      <BackLink href="/admin" label={t("home.back")} />
      {added && <p role="status" className="mb-4 rounded-xl bg-done-bg px-4 py-3 text-done-ink">{t("admin.clientAdded")}</p>}
      <PageHeader title={t("nav.clients")} sub={t("clients.sub")} action={<Link href="/admin/clients/new" className="btn-primary btn">{t("admin.addClient")}</Link>} />
      {clients.length === 0 ? (
        <Empty text={t("clients.none")} />
      ) : (
        <ul className="flex flex-col gap-3">
          {clients.map((c) => {
            const units = c.sites.reduce((s, x) => s + x.units.length, 0);
            const open = c.sites.reduce((s, x) => s + x._count.jobs, 0);
            return (
              <li key={c.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="h2">{c.name}</h2>
                    <p className="text-sm text-muted">
                      {t("clients.contract")}: {fmtDate(c.contractStart)} – {fmtDate(c.contractEnd)}
                    </p>
                    <p className="text-sm text-muted">
                      {t("clients.contact")}:{" "}
                      {c.users.length
                        ? c.users.map((u) => (
                            <span key={u.id} className="me-2">
                              <bdi>{u.name}</bdi> <bdi dir="ltr">{u.phone.replace("+966", "0")}</bdi>
                            </span>
                          ))
                        : t("clients.noContact")}
                    </p>
                  </div>
                  <dl className="flex gap-5 text-center">
                    <div><dt className="text-xs text-muted">{t("clients.sites")}</dt><dd className="text-xl font-bold">{c.sites.length}</dd></div>
                    <div><dt className="text-xs text-muted">{t("clients.units")}</dt><dd className="text-xl font-bold">{units}</dd></div>
                    <div><dt className="text-xs text-muted">{t("clients.open")}</dt><dd className={`text-xl font-bold ${open ? "text-urgent-ink" : ""}`}>{open}</dd></div>
                  </dl>
                </div>
                {c.sites.length ? (
                  <ul className="mt-3 grid gap-2 border-t border-ivory pt-3 sm:grid-cols-2">
                    {c.sites.map((s) => {
                      const area = siteArea(s);
                      const occupied = s.units.filter((u) => u.tenants.length).length;
                      return (
                        <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl bg-ivory px-3 py-2 text-sm">
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{s.name}</span>
                            <span className="text-muted">{area ? t(`area.${area}`) : <span className="text-urgent-ink">{t("admin.noArea")}</span>} · {t("home.unitsSub", { count: occupied })} / {s.units.length}</span>
                          </span>
                          {s._count.jobs > 0 && <span className="shrink-0 text-xs text-muted">{t("workers.openShort", { count: s._count.jobs })}</span>}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-3 border-t border-ivory pt-3 text-sm text-muted">{t("clients.noSites")}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
