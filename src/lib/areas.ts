// Service areas. Every site sits in one area and every field worker covers one
// or more. A job can only go to a worker who covers its site's area (Ali: a job
// in Al Khobar never goes to a worker who works in Dammam). Labels live in the
// translation files under "area.<CODE>".

export const AREAS = ["DAMMAM", "KHOBAR", "DHAHRAN", "QATIF", "JUBAIL", "AHSA", "RIYADH", "JEDDAH"] as const;
export type Area = (typeof AREAS)[number];

// Spellings people type into the free-text city field, so sites created before
// areas existed still get one without anyone re-entering them.
const ALIASES: Record<Area, string[]> = {
  DAMMAM: ["dammam", "ad dammam", "addammam", "الدمام", "دمام"],
  KHOBAR: ["khobar", "al khobar", "alkhobar", "al-khobar", "الخبر", "خبر"],
  DHAHRAN: ["dhahran", "al dhahran", "الظهران", "ظهران"],
  QATIF: ["qatif", "al qatif", "القطيف", "قطيف"],
  JUBAIL: ["jubail", "al jubail", "الجبيل", "جبيل"],
  AHSA: ["ahsa", "al ahsa", "al-ahsa", "hofuf", "al hofuf", "الأحساء", "الاحساء", "الهفوف"],
  RIYADH: ["riyadh", "ar riyadh", "الرياض", "رياض"],
  JEDDAH: ["jeddah", "jidda", "جدة", "جده"],
};

export function isArea(v: unknown): v is Area {
  return AREAS.includes(v as Area);
}

/**
 * Best guess of an area from a free-text city name, or null. Also finds the
 * city inside a longer address such as "Al Faisaliyah, Dammam" or "حي الشاطئ، الدمام".
 */
export function areaFromCity(city: string | null | undefined): Area | null {
  const words = ` ${(city ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(" ")} `;
  if (!words.trim()) return null;
  for (const a of AREAS) if (ALIASES[a].some((alias) => words.includes(` ${alias.replace(/-/g, " ")} `))) return a;
  return null;
}

/** The area of a site: the one set on it, else the one its city name implies. */
export function siteArea(site: { area: string | null; city: string }): Area | null {
  return isArea(site.area) ? site.area : areaFromCity(site.city);
}

/** Areas a worker covers. */
export function workerAreas(w: { areas: string }): Area[] {
  return w.areas.split(",").map((s) => s.trim()).filter(isArea);
}

/** Clean a list of submitted area codes into the stored form. */
export function areasValue(values: unknown[]): string {
  return [...new Set(values.map(String).filter(isArea))].join(",");
}

/**
 * Whether a worker may take a job at a site. Sites with no known area can go to
 * anyone (manual assignment only, auto-assign skips them). A worker whose areas
 * are not set yet can take any site; one whose areas are set never takes a site
 * outside them.
 */
export function coversSite(w: { areas: string }, site: { area: string | null; city: string }) {
  const area = siteArea(site);
  const covers = workerAreas(w);
  return !area || covers.length === 0 || covers.includes(area);
}
