import Link from "next/link";
import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { PageHeader } from "@/components/PortalShell";
import { Icon, type IconName } from "@/components/Icon";

type Tile = { href: string; icon: IconName; title: string; sub: string; badge?: number; primary?: boolean };

export default async function Settings() {
  const { t } = await getI18n();
  const newLeads = await db.lead.count({ where: { status: "NEW" } });
  const tiles: Tile[] = [
    { href: "/admin/clients/new", icon: "plus", title: t("admin.addClient"), sub: t("settings.addClientSub"), primary: true },
    { href: "/admin/workers/new", icon: "plus", title: t("admin.addWorker"), sub: t("settings.addWorkerSub"), primary: true },
    { href: "/admin/setup", icon: "sliders", title: t("settings.setup"), sub: t("settings.setupSub") },
    { href: "/admin/schedules", icon: "calendar", title: t("nav.schedules"), sub: t("settings.schedulesSub") },
    { href: "/admin/leads", icon: "lead", title: t("nav.leads"), sub: t("settings.leadsSub"), badge: newLeads },
    { href: "/admin/whatsapp", icon: "send", title: t("settings.whatsapp"), sub: t("settings.whatsappSub") },
    { href: "/admin/prices", icon: "wallet", title: t("settings.prices"), sub: t("settings.pricesSub") },
    { href: "/admin/screens", icon: "eye", title: t("nav.screens"), sub: t("settings.screensSub") },
  ];
  return (
    <>
      <PageHeader title={t("nav.settings")} sub={t("settings.sub")} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((x) => (
          <Link key={x.href} href={x.href} className="card flex items-start gap-3 transition-colors hover:bg-sage-tint/40">
            <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${x.primary ? "bg-sage-deep text-white" : "bg-sage-tint text-sage-deep"}`}>
              <Icon name={x.icon} size={22} />
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-2 font-semibold">
                {x.title}
                {x.badge ? <span className="rounded-full bg-sage-deep px-2 text-xs leading-5 text-white">{x.badge}</span> : null}
              </span>
              <span className="mt-0.5 block text-sm text-muted">{x.sub}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
