// Who may get a job automatically. Pure, so the admin screens can show why a
// job is still waiting using exactly the rules auto-assign uses.
import { siteArea, workerAreas, type Area } from "./areas";
import { isCategory, workerSkills, type Category } from "./categories";

type W = { areas: string; skills: string; active: boolean; role: string };

export type NoCandidate =
  | { reason: "NO_WORKERS" }
  | { reason: "NO_AREA_COVER"; area: Area }
  | { reason: "NO_SKILL"; area: Area | null; category: Category };

/**
 * Workers who may take a job at this site, best group first:
 *   1. workers who cover the site's area (any worker when the site has no area yet);
 *   2. if none of them fits, workers whose areas are not set yet.
 * A worker whose areas are set to somewhere else never gets it. Within a group,
 * when the job has a category, workers with that skill come first, then workers
 * whose skills are not set yet; never a worker whose skills are set to something else.
 */
export function candidates<T extends W>(all: T[], site: { area: string | null; city: string }, category?: string | null): { workers: T[] } | NoCandidate {
  const active = all.filter((w) => w.active && w.role === "WORKER");
  if (!active.length) return { reason: "NO_WORKERS" };
  const area = siteArea(site);
  const cat = isCategory(category) ? category : null;
  const bySkill = (group: T[]) => {
    if (!cat) return group;
    const skilled = group.filter((w) => workerSkills(w).includes(cat));
    return skilled.length ? skilled : group.filter((w) => workerSkills(w).length === 0);
  };
  const inArea = area ? active.filter((w) => workerAreas(w).includes(area)) : active;
  const noArea = area ? active.filter((w) => workerAreas(w).length === 0) : [];
  const workers = bySkill(inArea).length ? bySkill(inArea) : bySkill(noArea);
  if (workers.length) return { workers };
  if (area && !inArea.length && !noArea.length) return { reason: "NO_AREA_COVER", area };
  return { reason: "NO_SKILL", area, category: cat! };
}
