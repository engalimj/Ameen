import { getI18n } from "@/i18n";
import { createClientWithOwnerAction } from "@/app/actions/admin";
import { LOCALES } from "@/i18n/config";
import { BackLink, PageHeader } from "@/components/PortalShell";
import { SubmitButton } from "@/components/SubmitButton";
import { AreaSelect } from "@/components/AreaPicker";

function Field({ name, label, ...rest }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="label" htmlFor={`c-${name}`}>{label}</label>
      <input id={`c-${name}`} name={name} className="input" {...rest} />
    </div>
  );
}

export default async function NewClient({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t } = await getI18n();
  const { error } = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10);
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/admin/clients" label={t("common.back")} />
      <PageHeader title={t("admin.addClient")} sub={t("newClient.sub")} />
      <form action={createClientWithOwnerAction} className="card grid gap-4 p-6 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field name="name" label={t("newClient.company")} required />
        </div>
        <Field name="contractStart" label={t("setup.contractStart")} type="date" required defaultValue={today} />
        <Field name="contractEnd" label={t("setup.contractEnd")} type="date" required defaultValue={nextYear} />
        <Field name="monthlyFee" label={`${t("setup.monthlyFee")} (${t("common.optional")})`} inputMode="decimal" placeholder="0" />

        <h2 className="h2 mt-2 sm:col-span-2">{t("newClient.owner")}</h2>
        <Field name="ownerName" label={t("newClient.ownerName")} required />
        <Field name="phone" label={t("login.phone")} type="tel" required dir="ltr" placeholder="05X XXX XXXX" />
        <div>
          <label className="label" htmlFor="c-locale">{t("setup.language")}</label>
          <select id="c-locale" name="locale" className="input">
            {Object.entries(LOCALES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
        <Field name="email" label={`${t("setup.email")} (${t("common.optional")})`} type="email" dir="ltr" />

        <h2 className="h2 mt-2 sm:col-span-2">{t("newClient.firstSite")} <span className="text-sm font-normal text-muted">({t("common.optional")})</span></h2>
        <Field name="siteName" label={t("newClient.siteName")} />
        <div>
          <label className="label" htmlFor="c-area">{t("setup.area")}</label>
          <AreaSelect t={t} id="c-area" />
        </div>
        <Field name="city" label={`${t("newClient.city")} (${t("common.optional")})`} />
        <p className="text-sm text-muted sm:col-span-2">{t("newClient.siteHint")}</p>

        {error && <p role="alert" className="text-sm text-urgent-ink sm:col-span-2">{t(error === "phone" ? "setup.phoneTaken" : "setup.userError")}</p>}
        <SubmitButton className="btn-primary btn sm:col-span-2">{t("newClient.submit")}</SubmitButton>
      </form>
    </div>
  );
}
