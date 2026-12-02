import { getI18n } from "@/i18n";
import { createWorkerAction } from "@/app/actions/admin";
import { LOCALES } from "@/i18n/config";
import { adminOptions } from "@/lib/options";
import { BackLink, PageHeader } from "@/components/PortalShell";
import { SubmitButton } from "@/components/SubmitButton";
import { AreaCheckboxes, SkillCheckboxes } from "@/components/AreaPicker";

const ERRORS = { phone: "setup.phoneTaken", employeeNo: "setup.employeeNoTaken", areas: "newWorker.areasError" } as const;

export default async function NewWorker({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t } = await getI18n();
  const { error } = await searchParams;
  const { subs } = await adminOptions();
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/admin/workers" label={t("common.back")} />
      <PageHeader title={t("admin.addWorker")} sub={t("newWorker.sub")} />
      <form action={createWorkerAction} className="card grid gap-4 p-6 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="w-name">{t("setup.name")}</label>
          <input id="w-name" name="name" className="input" required />
        </div>
        <div>
          <label className="label" htmlFor="w-phone">{t("login.phone")}</label>
          <input id="w-phone" name="phone" type="tel" className="input" required dir="ltr" placeholder="05X XXX XXXX" />
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="label">{t("workers.areas")}</legend>
          <p className="mb-2 text-sm text-muted">{t("newWorker.areasHint")}</p>
          <AreaCheckboxes t={t} />
        </fieldset>
        <fieldset className="sm:col-span-2">
          <legend className="label">{t("workers.skills")} ({t("common.optional")})</legend>
          <p className="mb-2 text-sm text-muted">{t("newWorker.skillsHint")}</p>
          <SkillCheckboxes t={t} />
        </fieldset>
        <div>
          <label className="label" htmlFor="w-emp">{t("setup.employeeNo")} ({t("common.optional")})</label>
          <input id="w-emp" name="employeeNo" className="input" dir="ltr" placeholder="AM-1001" />
        </div>
        <div>
          <label className="label" htmlFor="w-sub">{t("workers.company")} ({t("common.optional")})</label>
          <select id="w-sub" name="subcontractorId" className="input" defaultValue="">
            <option value="">—</option>
            {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="w-locale">{t("setup.language")}</label>
          <select id="w-locale" name="locale" className="input">
            {Object.entries(LOCALES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
        {error && (
          <p role="alert" className="text-sm text-urgent-ink sm:col-span-2">
            {t(ERRORS[error as keyof typeof ERRORS] ?? "setup.userError")}
          </p>
        )}
        <SubmitButton className="btn-primary btn sm:col-span-2">{t("newWorker.submit")}</SubmitButton>
      </form>
    </div>
  );
}
