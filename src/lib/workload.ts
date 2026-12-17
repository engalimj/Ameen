import "server-only";
import { db } from "./db";
import { type Category } from "./categories";
import { candidates, type NoCandidate } from "./candidates";

const RIYADH_MS = 3 * 3600_000;

/** Open jobs per worker, used to pick who is free. */
export async function openJobsByWorker() {
  const rows = await db.job.groupBy({
    by: ["assigneeId"],
    where: { assigneeId: { not: null }, status: { in: ["NEW", "SCHEDULED", "IN_PROGRESS"] } },
    _count: true,
  });
  return Object.fromEntries(rows.map((r) => [r.assigneeId!, r._count])) as Record<string, number>;
}

/** Start and end of the Riyadh calendar day that contains `when`. */
export function riyadhDayRange(when: Date) {
  const r = new Date(when.getTime() + RIYADH_MS);
  const start = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), r.getUTCDate()) - RIYADH_MS);
  return { start, end: new Date(start.getTime() + 86400_000) };
}

/** The next full hour, the default time for a job assigned without one. */
export function nextFullHour(now = new Date()) {
  return new Date(Math.ceil(now.getTime() / 3600_000) * 3600_000);
}

/** Jobs per worker on the Riyadh day that contains `when` (every status, so finished work still counts). */
export async function jobsOnDayByWorker(when: Date) {
  const { start, end } = riyadhDayRange(when);
  const rows = await db.job.groupBy({
    by: ["assigneeId"],
    where: { assigneeId: { not: null }, scheduledFor: { gte: start, lt: end } },
    _count: true,
  });
  return Object.fromEntries(rows.map((r) => [r.assigneeId!, r._count])) as Record<string, number>;
}

export type AutoPick = { workerId: string } | { workerId: null; reason: NoCandidate["reason"] };

/**
 * Pick the worker for a job automatically, following `candidates` (area first,
 * then workers with no area set; right skill first, then skills not set). Among
 * those, the one with the fewest jobs that day wins. Ties go to the one with
 * fewer open jobs overall, then by employee number.
 */
export async function pickWorker(siteId: string, when: Date, category?: Category | null): Promise<AutoPick> {
  const site = await db.site.findUniqueOrThrow({ where: { id: siteId } });
  const found = candidates(await db.user.findMany({ where: { role: "WORKER", active: true } }), site, category);
  if (!("workers" in found)) return { workerId: null, reason: found.reason };
  const workers = found.workers;
  const [day, open] = await Promise.all([jobsOnDayByWorker(when), openJobsByWorker()]);
  workers.sort(
    (a, b) =>
      (day[a.id] ?? 0) - (day[b.id] ?? 0) ||
      (open[a.id] ?? 0) - (open[b.id] ?? 0) ||
      (a.employeeNo ?? "~").localeCompare(b.employeeNo ?? "~") ||
      a.name.localeCompare(b.name),
  );
  return { workerId: workers[0].id };
}
