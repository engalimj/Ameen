import type { T } from "@/i18n";
import { AREAS } from "@/lib/areas";
import { CATEGORIES } from "@/lib/categories";

/** Tick boxes for the service areas a technician covers. */
export function AreaCheckboxes({ t, selected = [], name = "areas" }: { t: T; selected?: string[]; name?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {AREAS.map((a) => (
        <label
          key={a}
          className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border-2 border-line bg-white px-3 text-sm font-medium has-[:checked]:border-sage-deep has-[:checked]:bg-sage-tint"
        >
          <input type="checkbox" name={name} value={a} defaultChecked={selected.includes(a)} className="accent-sage-deep" />
          {t(`area.${a}`)}
        </label>
      ))}
    </div>
  );
}

/** One service area for a site. */
export function AreaSelect({ t, id, defaultValue = "", required, className = "input" }: { t: T; id: string; defaultValue?: string; required?: boolean; className?: string }) {
  return (
    <select id={id} name="area" aria-label={t("setup.area")} className={className} defaultValue={defaultValue} required={required}>
      <option value="">{required ? t("common.choose") : t("setup.areaNone")}</option>
      {AREAS.map((a) => <option key={a} value={a}>{t(`area.${a}`)}</option>)}
    </select>
  );
}

/** Tick boxes for the kinds of problem a technician fixes. */
export function SkillCheckboxes({ t, selected = [] }: { t: T; selected?: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {CATEGORIES.map((c) => (
        <label
          key={c}
          className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border-2 border-line bg-white px-3 text-sm font-medium has-[:checked]:border-sage-deep has-[:checked]:bg-sage-tint"
        >
          <input type="checkbox" name="skills" value={c} defaultChecked={selected.includes(c)} className="accent-sage-deep" />
          {t(`category.${c}`)}
        </label>
      ))}
    </div>
  );
}
