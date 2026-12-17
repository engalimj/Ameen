import type { Subcontractor, User } from "@prisma/client";
import type { T } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { workerAreas } from "@/lib/areas";
import { workerSkills } from "@/lib/categories";
import { AreaCheckboxes, SkillCheckboxes } from "./AreaPicker";

/** Every detail of a technician, for both "add" and "edit". */
export function WorkerFields({ t, subs, worker }: { t: T; subs: Subcontractor[]; worker?: User }) {
  return (
    <>
      {worker && <input type="hidden" name="id" value={worker.id} />}
      <div>
        <label className="label" htmlFor="w-name">{t("setup.name")}</label>
        <input id="w-name" name="name" className="input" required defaultValue={worker?.name} />
      </div>
      <div>
        <label className="label" htmlFor="w-phone">{t("login.phone")}</label>
        <input id="w-phone" name="phone" type="tel" className="input" required dir="ltr" placeholder="05X XXX XXXX" defaultValue={worker?.phone.replace("+966", "0")} />
      </div>
      <fieldset className="sm:col-span-2">
        <legend className="label">{t("workers.areas")}</legend>
        <p className="mb-2 text-sm text-muted">{t("newWorker.areasHint")}</p>
        <AreaCheckboxes t={t} selected={worker ? workerAreas(worker) : []} />
      </fieldset>
      <fieldset className="sm:col-span-2">
        <legend className="label">{t("workers.skills")} ({t("common.optional")})</legend>
        <p className="mb-2 text-sm text-muted">{t("newWorker.skillsHint")}</p>
        <SkillCheckboxes t={t} selected={worker ? workerSkills(worker) : []} />
      </fieldset>
      <div>
        <label className="label" htmlFor="w-emp">{t("setup.employeeNo")} ({t("common.optional")})</label>
        <input id="w-emp" name="employeeNo" className="input" dir="ltr" placeholder="AM-1001" defaultValue={worker?.employeeNo ?? ""} />
      </div>
      <div>
        <label className="label" htmlFor="w-sub">{t("workers.company")} ({t("common.optional")})</label>
        <select id="w-sub" name="subcontractorId" className="input" defaultValue={worker?.subcontractorId ?? ""}>
          <option value="">—</option>
          {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="w-locale">{t("setup.language")}</label>
        <select id="w-locale" name="locale" className="input" defaultValue={worker?.locale ?? "ar"}>
          {Object.entries(LOCALES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>
    </>
  );
}

/** Error texts for the technician form. */
export function workerFormMessages(t: T) {
  return {
    name: t("workerForm.err.name"),
    phone: t("workerForm.err.phone"),
    areas: t("newWorker.areasError"),
    phoneTaken: t("workerForm.err.phoneTaken"),
    employeeNo: t("setup.employeeNoTaken"),
    default: t("setup.userError"),
  };
}
