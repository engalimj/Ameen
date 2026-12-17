"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { assignWaitingJobs } from "@/lib/jobs";
import { areasValue } from "@/lib/areas";
import { skillsValue } from "@/lib/categories";
import { normalizePhone } from "@/lib/phone";
import { isLocale } from "@/i18n/config";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Error codes: name | phone | areas | phoneTaken | employeeNo. */
export type WorkerFormState = { error?: string; who?: string };

/**
 * Add a technician (no id) or save one (with id). On a problem it returns the
 * reason and the form keeps what was typed. A number that belongs to a
 * switched-off technician brings that technician back instead of failing.
 */
export async function saveWorkerAction(_prev: WorkerFormState, formData: FormData): Promise<WorkerFormState> {
  await requireRole("ADMIN");
  const id = str(formData, "id") || null;
  const name = str(formData, "name");
  const phone = normalizePhone(str(formData, "phone"));
  const areas = areasValue(formData.getAll("areas"));
  const employeeNo = str(formData, "employeeNo").toUpperCase() || null;
  if (!name) return { error: "name" };
  if (!phone) return { error: "phone" };
  if (!areas) return { error: "areas" };
  const owner = await db.user.findUnique({ where: { phone } });
  let reactivate: string | null = null;
  if (owner && owner.id !== id) {
    if (!id && owner.role === "WORKER" && !owner.active) reactivate = owner.id;
    else return { error: "phoneTaken", who: owner.name };
  }
  const targetId = id ?? reactivate;
  if (employeeNo && (await db.user.findFirst({ where: { employeeNo, ...(targetId ? { id: { not: targetId } } : {}) } }))) return { error: "employeeNo" };
  const locale = str(formData, "locale");
  const data = {
    name,
    phone,
    areas,
    skills: skillsValue(formData.getAll("skills")),
    employeeNo,
    locale: isLocale(locale) ? locale : "ar",
    subcontractorId: str(formData, "subcontractorId") || null,
  };
  const saved = targetId
    ? await db.user.update({ where: { id: targetId, role: "WORKER" }, data: { ...data, ...(reactivate ? { active: true } : {}) } })
    : await db.user.create({ data: { ...data, role: "WORKER" } });
  // Jobs waiting for someone in this technician's areas go to them now.
  await assignWaitingJobs(null);
  revalidatePath("/admin/workers");
  redirect(id ? `/admin/workers/${saved.id}?saved=1` : `/admin/workers?${reactivate ? "reactivated" : "added"}=${saved.id}`);
}

/**
 * Switch a technician off: they can no longer sign in, and jobs they had not
 * started go back to the pool and are handed out again. Nothing is deleted,
 * so their history stays and they can be switched back on.
 */
export async function setWorkerActiveAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = str(formData, "id");
  const active = str(formData, "active") === "true";
  await db.user.update({ where: { id, role: "WORKER" }, data: { active, ...(active ? {} : { sessions: { deleteMany: {} } }) } });
  if (!active) {
    await db.job.updateMany({ where: { assigneeId: id, status: { in: ["NEW", "SCHEDULED"] } }, data: { assigneeId: null, status: "NEW" } });
  }
  await assignWaitingJobs(null);
  revalidatePath("/admin/workers");
  redirect(`/admin/workers/${id}?${active ? "on" : "off"}=1`);
}
