import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n";
import { loadCatalog } from "@/lib/pricing";
import { BackLink, PageHeader } from "@/components/PortalShell";
import { SubmitButton } from "@/components/SubmitButton";
import { updatePriceAction } from "@/app/actions/whatsapp";

// The price list behind the WhatsApp agent's estimates. Each row keeps its
// source and the date it was last checked; saving a row marks it checked today.

const STALE_DAYS = 45;

export default async function Prices({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireRole("ADMIN");
  const { t, locale, fmtDate } = await getI18n();
  const sp = await searchParams;
  const { labor, materials } = await loadCatalog();
  const stale = (d: Date) => Date.now() - d.getTime() > STALE_DAYS * 86400_000;
  const sections = [
    { table: "labor", title: t("prices.labor"), rows: labor.map((r) => ({ ...r, unit: "job" })) },
    { table: "material", title: t("prices.materials"), rows: materials },
  ];
  return (
    <>
      <BackLink href="/admin/settings" label={t("nav.settings")} />
      <PageHeader title={t("prices.title")} sub={t("prices.sub")} />
      {sp.saved && <p className="card mb-3 bg-done-bg text-done-ink">{t("prices.saved")}</p>}
      {sp.error && <p className="card mb-3 bg-urgent-bg text-urgent-ink">{t("prices.error")}</p>}
      {sections.map((sec) => (
        <section key={sec.table} className="mb-6">
          <h2 className="h2 mb-2">{sec.title}</h2>
          <ul className="flex flex-col gap-2">
            {sec.rows.map((r) => (
              <li key={r.id} className="card">
                <form action={updatePriceAction} className="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="table" value={sec.table} />
                  <div className="min-w-48 flex-1">
                    <p className="font-semibold">{locale === "en" ? r.nameEn : r.nameAr}</p>
                    <p className="text-xs text-muted">
                      {r.key} · {t(`prices.unit.${r.unit}` as never)} ·{" "}
                      {r.source === "PLACEHOLDER" ? <span className="text-wait-ink">{t("prices.placeholder")}</span> : r.source} ·{" "}
                      <span className={stale(r.checkedAt) ? "text-urgent-ink" : ""}>{t("prices.checked", { date: fmtDate(r.checkedAt) })}</span>
                    </p>
                  </div>
                  <label className="flex flex-col text-xs">
                    {t("prices.min")}
                    <input name="min" inputMode="decimal" defaultValue={r.minPrice / 100} className="input min-h-9 w-24" required />
                  </label>
                  <label className="flex flex-col text-xs">
                    {t("prices.max")}
                    <input name="max" inputMode="decimal" defaultValue={r.maxPrice / 100} className="input min-h-9 w-24" required />
                  </label>
                  <label className="flex flex-col text-xs">
                    {t("prices.source")}
                    <input name="source" defaultValue={r.source === "PLACEHOLDER" ? "" : r.source} placeholder="SACO, Amazon.sa…" className="input min-h-9 w-36" />
                  </label>
                  <label className="flex flex-col text-xs">
                    {t("prices.link")}
                    <input name="sourceUrl" type="url" defaultValue={r.sourceUrl ?? ""} className="input min-h-9 w-48" dir="ltr" />
                  </label>
                  <SubmitButton className="btn-secondary btn min-h-9 text-sm">{t("common.save")}</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
