import "server-only";
import { db } from "./db";
import { isOverdue, LATE_START_MINUTES } from "./constants";
import { riyadhDayRange } from "./workload";

const OPEN = ["NEW", "SCHEDULED", "IN_PROGRESS"];

/** Whether a job should have started by now: an overdue request, or a scheduled job well past its time. */
export function isLate(job: { status: string; createdAt: Date; startedAt: Date | null; source: string; scheduledFor: Date | null }, now = new Date()) {
  if (job.startedAt || (job.status !== "NEW" && job.status !== "SCHEDULED")) return false;
  if (isOverdue(job, now)) return true;
  return !!job.scheduledFor && now.getTime() - job.scheduledFor.getTime() > LATE_START_MINUTES * 60_000;
}

/**
 * Everything the supervisor needs for the Riyadh day: jobs scheduled today, jobs
 * still open from before, and jobs finished today; who holds each; and the day's
 * activity log.
 */
export async function todayBoard(now = new Date()) {
  const { start, end } = riyadhDayRange(now);
  const [jobs, workers, events] = await Promise.all([
    db.job.findMany({
      where: {
        OR: [
          { scheduledFor: { gte: start, lt: end } },
          { status: { in: OPEN }, OR: [{ scheduledFor: null }, { scheduledFor: { lt: start } }] },
          { finishedAt: { gte: start, lt: end } },
        ],
      },
      include: { site: true, unit: true, assignee: true },
      orderBy: [{ priority: "desc" }, { scheduledFor: "asc" }, { createdAt: "asc" }],
    }),
    db.user.findMany({ where: { role: "WORKER", active: true }, orderBy: [{ employeeNo: "asc" }, { name: "asc" }] }),
    db.jobEvent.findMany({
      where: { createdAt: { gte: start, lt: end } },
      include: { job: { select: { id: true, number: true, title: true, assigneeId: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  ]);
  const actorIds = [...new Set(events.map((e) => e.actorId).filter((id): id is string => !!id))];
  const actors = Object.fromEntries((await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const log = events.map((e) => ({ ...e, actorName: e.actorId ? (actors[e.actorId] ?? null) : null }));
  const done = jobs.filter((j) => j.status === "NEEDS_APPROVAL" || j.status === "COMPLETED");
  const inProgress = jobs.filter((j) => j.status === "IN_PROGRESS");
  const late = jobs.filter((j) => isLate(j, now));
  const waiting = jobs.filter((j) => !j.assigneeId && OPEN.includes(j.status));
  const notStarted = jobs.filter((j) => (j.status === "NEW" || j.status === "SCHEDULED") && !isLate(j, now));
  const byWorker = workers.map((w) => {
    const mine = jobs.filter((j) => j.assigneeId === w.id);
    return { worker: w, jobs: mine, done: mine.filter((j) => done.includes(j)).length };
  });
  return { jobs, done, inProgress, late, waiting, notStarted, byWorker, log, start };
}
