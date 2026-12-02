import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n";
import { PortalShell } from "@/components/PortalShell";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("ADMIN");
  const { t } = await getI18n();
  return (
    <PortalShell
      user={user}
      portalLabel={t("portal.ADMIN")}
      // One purpose per tab. Everything for adding or changing things sits behind Settings.
      nav={[
        { href: "/admin", label: t("nav.home"), icon: "home" },
        { href: "/admin/jobs", label: t("nav.jobs"), icon: "jobs" },
        { href: "/admin/workers", label: t("nav.workers"), icon: "users" },
        { href: "/admin/clients", label: t("nav.clients"), icon: "building" },
        { href: "/admin/payments", label: t("nav.payments"), icon: "wallet" },
      ]}
      settings={{ href: "/admin/settings", label: t("nav.settings") }}
    >
      {children}
    </PortalShell>
  );
}
