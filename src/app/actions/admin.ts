"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { approveJob, assignJob, autoAssignJob, rejectJob, createJob, generateScheduledJobs, workerCoversJob } from "@/lib/jobs";
import { addBillLine, generateBills, markBillPaid } from "@/lib/payments";
import { runReminders, sendBillReminder } from "@/lib/reminders";
import { notifyInApp, sendWhatsApp } from "@/lib/messaging";
import { areasValue, coversSite, isArea } from "@/lib/areas";
import { normalizePhone } from "@/lib/phone";
import { sarToHalalas } from "@/lib/money";
import { FREQUENCIES, JOB_TYPES, LINE_KINDS, PRIORITIES, ROLES } from "@/lib/constants";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => str(f, k) || null;

/** Parse "YYYY-MM-DDTHH:mm" from a datetime-local input as Riyadh time (UTC+3). */
function riyadhLocal(v: string) {
  const d = new Date(`${v}:00+03:00`);
  return isNaN(d.getTime()) ? null : d;
}

export async function assignAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const jobId = str(formData, "jobId");
  const assigneeId = str(formData, "assigneeId");
  const when = riyadhLocal(str(formData, "scheduledFor"));
  if (!assigneeId || !when) redirect(`/admin/jobs/${jobId}?error=assign`);
  if (!(await workerCoversJob(jobId, assigneeId))) redirect(`/admin/jobs/${jobId}?error=area`);
  await assignJob(jobId, assigneeId, when, admin.id);
  redirect(`/admin/jobs/${jobId}?assigned=1`);
}

/** Let the system pick: the worker in the job's area with the fewest jobs that day. */
export async function autoAssignAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const jobId = str(formData, "jobId");
  const back = str(formData, "back") || `/admin/jobs/${jobId}`;
  const ok = await autoAssignJob(jobId, admin.id);
  revalidatePath(back);
  redirect(withParam(back, ok ? "assigned=1" : "error=noWorker"));
}

/** Auto-assign every open job that has no worker yet. */
export async function autoAssignAllAction() {
  const admin = await requireRole("ADMIN");
  const jobs = await db.job.findMany({ where: { assigneeId: null, status: { in: ["NEW", "SCHEDULED"] } }, orderBy: [{ priority: "desc" }, { createdAt: "asc" }], select: { id: true } });
  let done = 0;
  for (const j of jobs) if (await autoAssignJob(j.id, admin.id)) done++;
  revalidatePath("/admin/jobs/assign");
  redirect(`/admin/jobs/assign?auto=${done}&left=${jobs.length - done}`);
}

function withParam(url: string, param: string) {
  return url.includes("?") ? `${url}&${param}` : `${url}?${param}`;
}

export async function createJobAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const parsed = z
    .object({
      type: z.enum(JOB_TYPES),
      title: z.string().min(3).max(120),
      siteId: z.string().min(1),
      priority: z.enum(PRIORITIES),
    })
    .safeParse({ type: str(formData, "type"), title: str(formData, "title"), siteId: str(formData, "siteId"), priority: str(formData, "priority") || "NORMAL" });
  if (!parsed.success) redirect("/admin/jobs/new?error=1");
  const when = riyadhLocal(str(formData, "scheduledFor"));
  const chosen = opt(formData, "assigneeId");
  if (chosen) {
    const [site, worker] = await Promise.all([db.site.findUnique({ where: { id: parsed.data.siteId } }), db.user.findUnique({ where: { id: chosen } })]);
    if (!site || !worker || !coversSite(worker, site)) redirect("/admin/jobs/new?error=area");
  }
  const job = await createJob({
    ...parsed.data,
    description: opt(formData, "description") ?? undefined,
    unitId: opt(formData, "unitId"),
    assigneeId: opt(formData, "assigneeId"),
    scheduledFor: when,
    checklistTemplateId: opt(formData, "checklistTemplateId"),
    source: "REQUEST",
    requesterId: admin.id,
    actorId: admin.id,
  });
  redirect(`/admin/jobs/${job.id}`);
}

export async function createScheduleAction(formData: FormData) {
  await requireRole("ADMIN");
  const frequency = str(formData, "frequency");
  const jobType = str(formData, "jobType");
  if (!FREQUENCIES.includes(frequency as never) || !JOB_TYPES.includes(jobType as never)) redirect("/admin/schedules?error=1");
  await db.schedule.create({
    data: {
      siteId: str(formData, "siteId"),
      jobType,
      title: str(formData, "title"),
      frequency,
      dayOfWeek: frequency === "WEEKLY" ? Number(str(formData, "dayOfWeek")) : null,
      dayOfMonth: frequency === "MONTHLY" ? Math.min(28, Math.max(1, Number(str(formData, "dayOfMonth")) || 1)) : null,
      timeSlot: str(formData, "timeSlot") || "09:00",
      defaultAssigneeId: opt(formData, "defaultAssigneeId"),
      checklistTemplateId: opt(formData, "checklistTemplateId"),
    },
  });
  revalidatePath("/admin/schedules");
}

export async function toggleScheduleAction(formData: FormData) {
  await requireRole("ADMIN");
  const s = await db.schedule.findUniqueOrThrow({ where: { id: str(formData, "id") } });
  await db.schedule.update({ where: { id: s.id }, data: { active: !s.active } });
  revalidatePath("/admin/schedules");
}

export async function generateTodayAction() {
  await requireRole("ADMIN");
  const n = await generateScheduledJobs();
  redirect(`/admin/schedules?generated=${n}`);
}

// ---- Payments ----

export async function generateBillsAction(formData: FormData) {
  await requireRole("ADMIN");
  const period = str(formData, "period");
  if (!/^\d{4}-\d{2}$/.test(period)) redirect("/admin/payments");
  const n = await generateBills(period);
  redirect(`/admin/payments?month=${period}&generated=${n}`);
}

export async function markPaidAction(formData: FormData) {
  await requireRole("ADMIN");
  const bill = await markBillPaid(str(formData, "billId"), { gateway: "MANUAL", method: str(formData, "method") || "CASH" });
  redirect(`/admin/payments?month=${bill?.period ?? ""}`);
}

export async function remindNowAction(formData: FormData) {
  await requireRole("ADMIN");
  const billId = str(formData, "billId");
  const n = await sendBillReminder(billId, "MANUAL", true);
  const bill = await db.bill.findUnique({ where: { id: billId } });
  redirect(`/admin/payments?month=${bill?.period ?? ""}&reminded=${n}`);
}

export async function runRemindersAction(formData: FormData) {
  await requireRole("ADMIN");
  const n = await runReminders();
  redirect(`/admin/payments?month=${str(formData, "period")}&reminded=${n}`);
}

export async function addLineAction(formData: FormData) {
  await requireRole("ADMIN");
  const kind = str(formData, "kind");
  const amount = sarToHalalas(str(formData, "amount"));
  if (!LINE_KINDS.includes(kind as never) || amount <= 0) redirect(`/admin/payments`);
  const billId = str(formData, "billId");
  const bill = await db.bill.findUniqueOrThrow({ where: { id: billId } });
  if (bill.status === "DUE") await addBillLine(billId, kind as never, amount, opt(formData, "note") ?? undefined);
  redirect(`/admin/payments?month=${bill.period}`);
}

// ---- Setup: clients, sites, units, subcontractors, people ----

export async function createClientAction(formData: FormData) {
  await requireRole("ADMIN");
  await db.client.create({
    data: {
      name: str(formData, "name"),
      contractStart: new Date(str(formData, "contractStart")),
      contractEnd: new Date(str(formData, "contractEnd")),
      monthlyFee: sarToHalalas(str(formData, "monthlyFee")),
    },
  });
  revalidatePath("/admin/setup");
}

export async function createSiteAction(formData: FormData) {
  await requireRole("ADMIN");
  const area = str(formData, "area");
  await db.site.create({ data: { name: str(formData, "name"), city: str(formData, "city"), area: isArea(area) ? area : null, clientId: str(formData, "clientId") } });
  revalidatePath("/admin/setup");
}

export async function createUnitAction(formData: FormData) {
  await requireRole("ADMIN");
  await db.unit.create({
    data: {
      siteId: str(formData, "siteId"),
      label: str(formData, "label"),
      kind: str(formData, "kind") || "APARTMENT",
      monthlyRent: sarToHalalas(str(formData, "monthlyRent")),
      serviceCharge: sarToHalalas(str(formData, "serviceCharge")),
      ameenFee: sarToHalalas(str(formData, "ameenFee")),
      dueDay: Math.min(28, Math.max(1, Number(str(formData, "dueDay")) || 1)),
    },
  });
  revalidatePath("/admin/setup");
}

export async function createSubcontractorAction(formData: FormData) {
  await requireRole("ADMIN");
  await db.subcontractor.create({ data: { name: str(formData, "name"), phone: str(formData, "phone") } });
  revalidatePath("/admin/setup");
}

export async function createUserAction(formData: FormData) {
  await requireRole("ADMIN");
  const role = str(formData, "role");
  const phone = normalizePhone(str(formData, "phone"));
  if (!ROLES.includes(role as never) || !phone) redirect("/admin/setup?error=user");
  const exists = await db.user.findUnique({ where: { phone } });
  if (exists) redirect("/admin/setup?error=phone");
  const employeeNo = opt(formData, "employeeNo")?.toUpperCase() ?? null;
  if (employeeNo && (await db.user.findFirst({ where: { employeeNo } }))) redirect("/admin/setup?error=employeeNo");
  await db.user.create({
    data: {
      name: str(formData, "name"),
      phone,
      email: opt(formData, "email"),
      employeeNo,
      role,
      locale: str(formData, "locale") || "ar",
      clientId: role === "CLIENT" ? opt(formData, "clientId") : null,
      unitId: role === "TENANT" ? opt(formData, "unitId") : null,
      subcontractorId: role === "WORKER" ? opt(formData, "subcontractorId") : null,
      areas: role === "WORKER" ? areasValue(formData.getAll("areas")) : "",
    },
  });
  redirect("/admin/setup?created=1");
}

export async function updateLeadAction(formData: FormData) {
  await requireRole("ADMIN");
  await db.lead.update({ where: { id: str(formData, "id") }, data: { status: str(formData, "status") } });
  revalidatePath("/admin/leads");
}

export async function updateEmployeeNoAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = str(formData, "id");
  const employeeNo = opt(formData, "employeeNo")?.toUpperCase() ?? null;
  if (employeeNo && (await db.user.findFirst({ where: { employeeNo, id: { not: id } } }))) redirect("/admin/workers?error=employeeNo");
  await db.user.update({ where: { id }, data: { employeeNo } });
  revalidatePath("/admin/workers");
}

/** Assign straight from a list. Time defaults to the next full hour. */
export async function quickAssignAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const jobId = str(formData, "jobId");
  const assigneeId = str(formData, "assigneeId");
  const back = str(formData, "back") || "/admin";
  if (!assigneeId) redirect(back);
  if (!(await workerCoversJob(jobId, assigneeId))) redirect(withParam(back, "error=area"));
  const when = riyadhLocal(str(formData, "scheduledFor")) ?? new Date(Math.ceil(Date.now() / 3600_000) * 3600_000);
  await assignJob(jobId, assigneeId, when, admin.id);
  revalidatePath(back);
  redirect(withParam(back, "assigned=1"));
}

// ---- Quick add from the operations page: a client, a field worker ----

/** A new client with its owner contact (who signs in to the owner portal) and, optionally, its first site. */
export async function createClientWithOwnerAction(formData: FormData) {
  await requireRole("ADMIN");
  const name = str(formData, "name");
  const ownerName = str(formData, "ownerName");
  const phone = normalizePhone(str(formData, "phone"));
  const start = new Date(str(formData, "contractStart"));
  const end = new Date(str(formData, "contractEnd"));
  if (!name || !ownerName || !phone || isNaN(start.getTime()) || isNaN(end.getTime())) redirect("/admin/clients/new?error=1");
  if (await db.user.findUnique({ where: { phone } })) redirect("/admin/clients/new?error=phone");
  const siteName = str(formData, "siteName");
  const area = str(formData, "area");
  await db.client.create({
    data: {
      name,
      contractStart: start,
      contractEnd: end,
      monthlyFee: sarToHalalas(str(formData, "monthlyFee")),
      users: { create: { name: ownerName, phone, role: "CLIENT", locale: str(formData, "locale") || "ar", email: opt(formData, "email") } },
      ...(siteName ? { sites: { create: { name: siteName, city: str(formData, "city") || area.charAt(0) + area.slice(1).toLowerCase(), area: isArea(area) ? area : null } } } : {}),
    },
  });
  revalidatePath("/admin/setup");
  redirect("/admin/clients?added=1");
}

/** A new field worker with the areas they cover. */
export async function createWorkerAction(formData: FormData) {
  await requireRole("ADMIN");
  const phone = normalizePhone(str(formData, "phone"));
  const name = str(formData, "name");
  const areas = areasValue(formData.getAll("areas"));
  if (!name || !phone) redirect("/admin/workers/new?error=1");
  if (!areas) redirect("/admin/workers/new?error=areas");
  if (await db.user.findUnique({ where: { phone } })) redirect("/admin/workers/new?error=phone");
  const employeeNo = opt(formData, "employeeNo")?.toUpperCase() ?? null;
  if (employeeNo && (await db.user.findFirst({ where: { employeeNo } }))) redirect("/admin/workers/new?error=employeeNo");
  await db.user.create({
    data: { name, phone, role: "WORKER", areas, employeeNo, locale: str(formData, "locale") || "ar", subcontractorId: opt(formData, "subcontractorId") },
  });
  revalidatePath("/admin/workers");
  redirect("/admin/workers?added=1");
}

export async function updateWorkerAreasAction(formData: FormData) {
  await requireRole("ADMIN");
  await db.user.update({ where: { id: str(formData, "id"), role: "WORKER" }, data: { areas: areasValue(formData.getAll("areas")) } });
  revalidatePath("/admin/workers");
}

export async function updateSiteAreaAction(formData: FormData) {
  await requireRole("ADMIN");
  const area = str(formData, "area");
  await db.site.update({ where: { id: str(formData, "id") }, data: { area: isArea(area) ? area : null } });
  revalidatePath("/admin/setup");
}

// ---- Payments: message or remind many tenants at once ----

function selectedBills(formData: FormData) {
  return [...new Set(formData.getAll("billId").map(String).filter(Boolean))];
}

/** Send one message to the tenants of every selected bill, on WhatsApp and in the app. */
export async function bulkMessageAction(formData: FormData) {
  await requireRole("ADMIN");
  const period = str(formData, "period");
  const message = str(formData, "message").slice(0, 1000);
  const ids = selectedBills(formData);
  if (!ids.length || !message) redirect(`/admin/payments?month=${period}&bulkError=1`);
  const bills = await db.bill.findMany({ where: { id: { in: ids } }, include: { unit: { include: { tenants: { where: { active: true, role: "TENANT" } } } } } });
  const tenants = new Map(bills.flatMap((b) => b.unit.tenants).map((u) => [u.id, u]));
  let sent = 0;
  for (const u of tenants.values()) {
    const text = u.locale === "ar" ? `مرحبًا ${u.name}،\n${message}\nأمين · منشأتك في أيدٍ أمينة` : `Hello ${u.name},\n${message}\nAmeen · Your facilities, in trusted hands`;
    // Business-initiated WhatsApp needs an approved template; "general_notice" takes {name} and {message}.
    const res = await sendWhatsApp(u.phone, text, { name: "general_notice", language: u.locale, params: [u.name, message] });
    await notifyInApp(u.id, "MESSAGE", u.locale === "ar" ? "رسالة من أمين" : "Message from Ameen", text, "/tenant/payments");
    if (res.ok) sent++;
  }
  redirect(`/admin/payments?month=${period}&messaged=${sent}`);
}

/** Send a payment reminder now for every selected bill that is still due. */
export async function bulkRemindAction(formData: FormData) {
  await requireRole("ADMIN");
  const period = str(formData, "period");
  const ids = selectedBills(formData);
  if (!ids.length) redirect(`/admin/payments?month=${period}&bulkError=1`);
  let sent = 0;
  for (const id of ids) sent += await sendBillReminder(id, "MANUAL", true);
  redirect(`/admin/payments?month=${period}&reminded=${sent}`);
}

// ---- Approval on the owner's behalf, so finished work never waits forever ----

export async function adminApproveAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const jobId = str(formData, "jobId");
  await approveJob(jobId, admin.id, "ADMIN");
  redirect(`/admin/jobs/${jobId}?approved=1`);
}

export async function adminRejectAction(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const jobId = str(formData, "jobId");
  const reason = str(formData, "reason").slice(0, 500);
  if (!reason) redirect(`/admin/jobs/${jobId}?error=reason`);
  await rejectJob(jobId, admin.id, reason);
  redirect(`/admin/jobs/${jobId}?sentBack=1`);
}

// ---- Edit or delete a client after it was added ----

const back = (id: string, q: string) => `/admin/clients/${id}?${q}`;

export async function updateClientAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = str(formData, "id");
  const name = str(formData, "name");
  const start = new Date(str(formData, "contractStart"));
  const end = new Date(str(formData, "contractEnd"));
  if (!name || isNaN(start.getTime()) || isNaN(end.getTime())) redirect(back(id, "error=1"));
  await db.client.update({ where: { id }, data: { name, contractStart: start, contractEnd: end, monthlyFee: sarToHalalas(str(formData, "monthlyFee")) } });
  revalidatePath("/admin/clients");
  redirect(back(id, "saved=1"));
}

/** Add a contact (owner portal sign-in) to a client, or update an existing one. */
export async function saveClientContactAction(formData: FormData) {
  await requireRole("ADMIN");
  const clientId = str(formData, "clientId");
  const userId = opt(formData, "userId");
  const phone = normalizePhone(str(formData, "phone"));
  const name = str(formData, "name");
  if (!name || !phone) redirect(back(clientId, "error=contact"));
  const taken = await db.user.findUnique({ where: { phone } });
  if (taken && taken.id !== userId) redirect(back(clientId, "error=phone"));
  const data = { name, phone, email: opt(formData, "email"), locale: str(formData, "locale") || "ar" };
  if (userId) await db.user.update({ where: { id: userId, clientId, role: "CLIENT" }, data });
  else await db.user.create({ data: { ...data, role: "CLIENT", clientId } });
  revalidatePath(`/admin/clients/${clientId}`);
  redirect(back(clientId, "saved=1"));
}

/** Take a contact off the client. They can no longer sign in; their history stays. */
export async function removeClientContactAction(formData: FormData) {
  await requireRole("ADMIN");
  const clientId = str(formData, "clientId");
  const userId = str(formData, "userId");
  await db.user.update({ where: { id: userId, clientId, role: "CLIENT" }, data: { active: false, clientId: null, sessions: { deleteMany: {} } } });
  redirect(back(clientId, "saved=1"));
}

export async function saveClientSiteAction(formData: FormData) {
  await requireRole("ADMIN");
  const clientId = str(formData, "clientId");
  const siteId = opt(formData, "siteId");
  const name = str(formData, "name");
  const area = str(formData, "area");
  if (!name) redirect(back(clientId, "error=site"));
  const data = { name, city: str(formData, "city") || (isArea(area) ? area.charAt(0) + area.slice(1).toLowerCase() : ""), area: isArea(area) ? area : null };
  if (siteId) await db.site.update({ where: { id: siteId, clientId }, data });
  else await db.site.create({ data: { ...data, clientId } });
  revalidatePath(`/admin/clients/${clientId}`);
  redirect(back(clientId, "saved=1"));
}

/** A building can be removed only while nothing hangs on it (no jobs, no bills, no tenants). */
export async function deleteClientSiteAction(formData: FormData) {
  await requireRole("ADMIN");
  const clientId = str(formData, "clientId");
  const siteId = str(formData, "siteId");
  const [jobs, bills, tenants] = await Promise.all([
    db.job.count({ where: { siteId } }),
    db.bill.count({ where: { unit: { siteId } } }),
    db.user.count({ where: { unit: { siteId } } }),
  ]);
  if (jobs || bills || tenants) redirect(back(clientId, "error=siteInUse"));
  await db.$transaction([db.schedule.deleteMany({ where: { siteId } }), db.unit.deleteMany({ where: { siteId } }), db.site.delete({ where: { id: siteId, clientId } })]);
  redirect(back(clientId, "saved=1"));
}

/**
 * Delete a client. With no jobs or bills yet, everything about it is removed.
 * With history, it is archived instead so job and payment records stay intact:
 * hidden from lists, its people can no longer sign in, schedules stop and unpaid
 * bills are cancelled.
 */
export async function deleteClientAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = str(formData, "id");
  const siteIds = (await db.site.findMany({ where: { clientId: id }, select: { id: true } })).map((s) => s.id);
  const [jobs, bills] = await Promise.all([
    db.job.count({ where: { siteId: { in: siteIds } } }),
    db.bill.count({ where: { unit: { siteId: { in: siteIds } } } }),
  ]);
  const people = { OR: [{ clientId: id }, { unit: { siteId: { in: siteIds } } }] };
  if (!jobs && !bills) {
    await db.$transaction([
      db.user.updateMany({ where: people, data: { active: false, clientId: null, unitId: null } }),
      db.schedule.deleteMany({ where: { siteId: { in: siteIds } } }),
      db.unit.deleteMany({ where: { siteId: { in: siteIds } } }),
      db.site.deleteMany({ where: { clientId: id } }),
      db.client.delete({ where: { id } }),
    ]);
    revalidatePath("/admin/clients");
    redirect("/admin/clients?deleted=1");
  }
  const users = await db.user.findMany({ where: people, select: { id: true } });
  await db.$transaction([
    db.client.update({ where: { id }, data: { archivedAt: new Date() } }),
    db.user.updateMany({ where: { id: { in: users.map((u) => u.id) } }, data: { active: false } }),
    db.session.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } }),
    db.schedule.updateMany({ where: { siteId: { in: siteIds } }, data: { active: false } }),
    db.bill.updateMany({ where: { status: "DUE", unit: { siteId: { in: siteIds } } }, data: { status: "CANCELLED" } }),
  ]);
  revalidatePath("/admin/clients");
  redirect("/admin/clients?archived=1");
}

/** Bring an archived client back. People need to be re-enabled one by one from Setup. */
export async function restoreClientAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = str(formData, "id");
  await db.client.update({ where: { id }, data: { archivedAt: null } });
  await db.user.updateMany({ where: { clientId: id, role: "CLIENT" }, data: { active: true } });
  revalidatePath("/admin/clients");
  redirect(back(id, "saved=1"));
}
