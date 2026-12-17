import Link from "next/link";
import type { Job, Site, Unit, User } from "@prisma/client";
import type { T } from "@/i18n";
import { isOverdue } from "@/lib/constants";
import { autoAssignAction, quickAssignAction } from "@/app/actions/admin";
import { coversSite, siteArea } from "@/lib/areas";
import { candidates, type NoCandidate } from "@/lib/candidates";
import { riyadhInputValue, workerLabel } from "@/lib/options";
import { Chip, StatusChip } from "./StatusChip";
import { SubmitButton } from "./SubmitButton";

type Worker = User & { subcontractor: { name: string } | null; _open?: number };

/** A job card with an inline "assign to" picker, so the team can assign without opening the job. */
export function QuickAssignList({
  jobs,
  workers,
  load,
  t,
  fmt,
  back,
  empty,
}: {
  jobs: (Job & { site: Site; unit: Unit | null })[];
  workers: Worker[];
  load: Record<string, number>;
  t: T;
  fmt: (d: Date) => string;
  back: string;
  empty: string;
}) {
  if (!jobs.length) return <p className="card text-center text-muted">{empty}</p>;
  const nextHour = riyadhInputValue(new Date(Math.ceil(Date.now() / 3600_000) * 3600_000));
  return (
    <ul className="flex flex-col gap-2">
      {jobs.map((job) => {
        const area = siteArea(job.site);
        const eligible = workers.filter((w) => coversSite(w, job.site));
        const fit = candidates(workers, job.site, job.category);
        return (
        <li key={job.id} className="card flex flex-col gap-3 lg:flex-row lg:items-center">
          <Link href={`/admin/jobs/${job.id}`} className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted" dir="ltr">#{job.number}</span>
              <span className="text-xs text-muted">{t(`type.${job.type}` as never)}</span>
              {job.priority === "URGENT" && <Chip kind="URGENT" label={t("priority.URGENT")} />}
              {isOverdue(job) && <Chip kind="OVERDUE" label={t("status.OVERDUE")} />}
              <StatusChip status={job.status} t={t} />
            </div>
            <p className="mt-1 truncate font-semibold">{job.title}</p>
            <p className="text-sm text-muted">
              {job.site.name}{job.unit ? ` · ${job.unit.label}` : ""} · {area ? t(`area.${area}`) : <span className="text-urgent-ink">{t("admin.noArea")}</span>} · <bdi>{fmt(job.createdAt)}</bdi>
            </p>
          </Link>
          <div className="flex flex-col gap-2 lg:w-[540px]">
          <form action={quickAssignAction} className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
            <input type="hidden" name="jobId" value={job.id} />
            <input type="hidden" name="back" value={back} />
            <select name="assigneeId" required defaultValue="" className="input min-h-10 flex-1 text-sm" aria-label={t("job.assignee")}>
              <option value="" disabled>{t("admin.pickWorker")}</option>
              {eligible.map((w) => (
                <option key={w.id} value={w.id}>
                  {workerLabel(w)} ({t("workers.openShort", { count: load[w.id] ?? 0 })})
                </option>
              ))}
            </select>
            <input name="scheduledFor" type="datetime-local" defaultValue={nextHour} className="input min-h-10 w-auto text-sm" aria-label={t("job.scheduledFor")} />
            <SubmitButton className="btn-primary btn min-h-10 text-sm">{t("admin.assignShort")}</SubmitButton>
          </form>
          {"workers" in fit && (
            <form action={autoAssignAction} className="flex justify-end">
              <input type="hidden" name="jobId" value={job.id} />
              <input type="hidden" name="back" value={back} />
              <SubmitButton className="btn-quiet btn min-h-8 px-2 text-xs text-sage-deep">{t("admin.auto")}</SubmitButton>
            </form>
          )}
          {!("workers" in fit) && <p className="text-xs text-urgent-ink">{whyWaiting(fit, t)}</p>}
          </div>
        </li>
        );
      })}
    </ul>
  );
}

/** Why auto-assign can't place a job, in words the team can act on. */
export function whyWaiting(fit: NoCandidate, t: T) {
  if (fit.reason === "NO_WORKERS") return t("why.NO_WORKERS");
  if (fit.reason === "NO_AREA_COVER") return t("why.NO_AREA_COVER", { area: t(`area.${fit.area}` as never) });
  return t("why.NO_SKILL", { category: t(`category.${fit.category}` as never), area: fit.area ? t(`area.${fit.area}` as never) : "—" });
}
