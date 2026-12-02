import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import {
  deleteClientAction,
  deleteClientSiteAction,
  removeClientContactAction,
  restoreClientAction,
  saveClientContactAction,
  saveClientSiteAction,
  updateClientAction,
} from "@/app/actions/admin";
import { LOCALES } from "@/i18n/config";
import { siteArea } from "@/lib/areas";
import { BackLink, PageHeader } from "@/components/PortalShell";
import { SubmitButton } from "@/components/SubmitButton";
import { AreaSelect } from "@/components/AreaPicker";

const ERRORS: Record<string, string> = { phone: "setup.phoneTaken", siteInUse: "clients.siteInUse" };

function Field({ name, label, id, ...rest }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  id = id ?? `client-${name}`;
  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} name={name} className="input" {...rest} />
    </div>
  );
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

export default async function EditClient({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { t } = await getI18n();
  const client = await db.client.findUnique({
    where: { id },
    include: {
      users: { where: { role: "CLIENT" }, orderBy: { name: "asc" } },
      sites: { orderBy: { name: "asc" }, include: { _count: { select: { units: true, jobs: true } } } },
    },
  });
  if (!client) notFound();
  const languages = Object.entries(LOCALES);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <BackLink href="/admin/clients" label={t("nav.clients")} />
      <PageHeader title={t("clients.editTitle")} sub={client.name} />
      {sp.saved && <p role="status" className="rounded-xl bg-done-bg px-4 py-3 text-done-ink">{t("clients.saved")}</p>}
      {sp.error && <p role="alert" className="rounded-xl bg-urgent-bg px-4 py-3 text-urgent-ink">{t((ERRORS[sp.error] ?? "clients.error") as never)}</p>}
      {client.archivedAt && (
        <section className="card flex flex-col gap-2 border-2 border-wait-bg">
          <p className="font-semibold">{t("clients.archivedBadge")}</p>
          <p className="text-sm text-muted">{t("clients.restoreHint")}</p>
          <form action={restoreClientAction}>
            <input type="hidden" name="id" value={client.id} />
            <SubmitButton className="btn-secondary btn">{t("clients.restore")}</SubmitButton>
          </form>
        </section>
      )}

      <section className="card">
        <h2 className="h2 mb-3">{t("clients.details")}</h2>
        <form action={updateClientAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={client.id} />
          <div className="sm:col-span-2"><Field name="name" label={t("newClient.company")} defaultValue={client.name} required /></div>
          <Field name="contractStart" label={t("setup.contractStart")} type="date" defaultValue={ymd(client.contractStart)} required />
          <Field name="contractEnd" label={t("setup.contractEnd")} type="date" defaultValue={ymd(client.contractEnd)} required />
          <Field name="monthlyFee" label={t("setup.monthlyFee")} inputMode="decimal" defaultValue={String(client.monthlyFee / 100)} />
          <SubmitButton className="btn-primary btn self-end">{t("common.save")}</SubmitButton>
        </form>
      </section>

      <section className="card">
        <h2 className="h2">{t("clients.contacts")}</h2>
        <p className="mb-3 text-sm text-muted">{t("clients.contactsSub")}</p>
        <ul className="flex flex-col gap-2">
          {client.users.map((u) => (
            <li key={u.id} className="rounded-xl bg-ivory p-3">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words font-medium" dir="auto">{u.name}{!u.active && <span className="ms-2 text-xs text-urgent-ink">({t("clients.archivedBadge")})</span>}</span>
                  <span className="text-sm text-muted" dir="ltr">{u.phone.replace("+966", "0")}</span>
                  <span className="text-sm font-medium text-sage-deep">{t("common.edit")}</span>
                </summary>
                <form action={saveClientContactAction} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="clientId" value={client.id} />
                  <input type="hidden" name="userId" value={u.id} />
                  <Field name="name" id={`n-${u.id}`} label={t("newClient.ownerName")} defaultValue={u.name} required />
                  <Field name="phone" id={`p-${u.id}`} label={t("login.phone")} type="tel" dir="ltr" defaultValue={u.phone.replace("+966", "0")} required />
                  <Field name="email" id={`e-${u.id}`} label={`${t("setup.email")} (${t("common.optional")})`} type="email" dir="ltr" defaultValue={u.email ?? ""} />
                  <div>
                    <label className="label" htmlFor={`l-${u.id}`}>{t("setup.language")}</label>
                    <select id={`l-${u.id}`} name="locale" className="input" defaultValue={u.locale}>
                      {languages.map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  </div>
                  <SubmitButton className="btn-primary btn">{t("common.save")}</SubmitButton>
                </form>
                <form action={removeClientContactAction} className="mt-2">
                  <input type="hidden" name="clientId" value={client.id} />
                  <input type="hidden" name="userId" value={u.id} />
                  <SubmitButton className="btn-quiet btn min-h-9 px-2 text-sm text-urgent-ink">{t("clients.removeContact")}</SubmitButton>
                  <span className="ms-2 text-xs text-muted">{t("clients.removeContactConfirm")}</span>
                </form>
              </details>
            </li>
          ))}
        </ul>
        <details className="mt-3 rounded-xl border border-dashed border-line p-3">
          <summary className="cursor-pointer text-sm font-semibold text-sage-deep">{t("clients.addContact")}</summary>
          <form action={saveClientContactAction} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="clientId" value={client.id} />
            <Field name="name" id="new-contact-name" label={t("newClient.ownerName")} required />
            <Field name="phone" id="new-contact-phone" label={t("login.phone")} type="tel" dir="ltr" placeholder="05X XXX XXXX" required />
            <Field name="email" id="new-contact-email" label={`${t("setup.email")} (${t("common.optional")})`} type="email" dir="ltr" />
            <div>
              <label className="label" htmlFor="new-contact-locale">{t("setup.language")}</label>
              <select id="new-contact-locale" name="locale" className="input">
                {languages.map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <SubmitButton className="btn-primary btn">{t("clients.addContact")}</SubmitButton>
          </form>
        </details>
      </section>

      <section className="card">
        <h2 className="h2 mb-3">{t("clients.buildings")}</h2>
        <ul className="flex flex-col gap-2">
          {client.sites.map((s) => {
            const area = siteArea(s);
            const inUse = s._count.jobs > 0;
            return (
              <li key={s.id} className="rounded-xl bg-ivory p-3">
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words font-medium" dir="auto">{s.name}</span>
                    <span className="text-sm text-muted">{area ? t(`area.${area}`) : t("admin.noArea")} · {s._count.units} {t("clients.units")}</span>
                    <span className="text-sm font-medium text-sage-deep">{t("common.edit")}</span>
                  </summary>
                  <form action={saveClientSiteAction} className="mt-3 grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="clientId" value={client.id} />
                    <input type="hidden" name="siteId" value={s.id} />
                    <Field name="name" id={`sn-${s.id}`} label={t("newClient.siteName")} defaultValue={s.name} required />
                    <div>
                      <label className="label" htmlFor={`sa-${s.id}`}>{t("setup.area")}</label>
                      <AreaSelect t={t} id={`sa-${s.id}`} defaultValue={area ?? ""} />
                    </div>
                    <Field name="city" id={`sc-${s.id}`} label={t("newClient.city")} defaultValue={s.city} />
                    <SubmitButton className="btn-primary btn self-end">{t("common.save")}</SubmitButton>
                  </form>
                  {inUse ? (
                    <p className="mt-2 text-xs text-muted">{t("clients.siteInUse")}</p>
                  ) : (
                    <form action={deleteClientSiteAction} className="mt-2">
                      <input type="hidden" name="clientId" value={client.id} />
                      <input type="hidden" name="siteId" value={s.id} />
                      <SubmitButton className="btn-quiet btn min-h-9 px-2 text-sm text-urgent-ink">{t("clients.deleteSite")}</SubmitButton>
                    </form>
                  )}
                </details>
              </li>
            );
          })}
        </ul>
        <details className="mt-3 rounded-xl border border-dashed border-line p-3">
          <summary className="cursor-pointer text-sm font-semibold text-sage-deep">{t("clients.addSite")}</summary>
          <form action={saveClientSiteAction} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="clientId" value={client.id} />
            <Field name="name" id="new-site-name" label={t("newClient.siteName")} required />
            <div>
              <label className="label" htmlFor="new-site-area">{t("setup.area")}</label>
              <AreaSelect t={t} id="new-site-area" required />
            </div>
            <Field name="city" id="new-site-city" label={`${t("newClient.city")} (${t("common.optional")})`} />
            <SubmitButton className="btn-primary btn self-end">{t("clients.addSite")}</SubmitButton>
          </form>
        </details>
      </section>

      {!client.archivedAt && (
        <section className="card border-2 border-urgent-bg">
          <details>
            <summary className="cursor-pointer font-semibold text-urgent-ink">{t("clients.danger")}</summary>
            <p className="mt-2 text-sm text-muted">{t("clients.deleteHint")}</p>
            <form action={deleteClientAction} className="mt-3">
              <input type="hidden" name="id" value={client.id} />
              <SubmitButton className="btn-danger btn w-full sm:w-auto">
                <span className="min-w-0 break-words" dir="auto">{t("clients.deleteConfirm", { name: client.name })}</span>
              </SubmitButton>
            </form>
          </details>
        </section>
      )}
    </div>
  );
}
