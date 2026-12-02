// Problem categories a tenant can report, and the skills a field worker has.
// The two use the same codes so a request goes to a worker who handles that
// kind of problem (Ali: an AC fault goes to an AC technician, a leak to a
// plumber). Labels live in the translation files under "category.<CODE>".

export const CATEGORIES = ["AC", "PLUMBING", "ELECTRICAL", "CLEANING", "OTHER"] as const;
export type Category = (typeof CATEGORIES)[number];

export function isCategory(v: unknown): v is Category {
  return CATEGORIES.includes(v as Category);
}

/** Skills a worker has. Empty means nobody has set them yet. */
export function workerSkills(w: { skills: string }): Category[] {
  return w.skills.split(",").map((s) => s.trim()).filter(isCategory);
}

/** Clean a list of submitted skill codes into the stored form. */
export function skillsValue(values: unknown[]): string {
  return [...new Set(values.map(String).filter(isCategory))].join(",");
}

/** Cleaning requests are cleaning jobs; everything else is a repair. */
export function jobTypeFor(category: Category) {
  return category === "CLEANING" ? ("CLEANING" as const) : ("REPAIR" as const);
}
