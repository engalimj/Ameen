"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { createJob } from "@/lib/jobs";
import { saveFile, saveFiles } from "@/lib/storage";
import { CATEGORIES, jobTypeFor } from "@/lib/categories";
import { FILE_NAME, baseType } from "@/lib/media";
import { analyzeReport, type Analysis } from "@/lib/ai";
import { getI18n } from "@/i18n";

const RequestSchema = z.object({
  category: z.enum(CATEGORIES),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1000).optional(),
  priority: z.enum(["NORMAL", "URGENT"]),
  reportedBy: z.enum(["VOICE", "VIDEO"]).optional(),
});

/** A file saved by analyzeRecording, posted back with the request. Only our own upload URLs pass. */
function savedUrl(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  const m = /^\/api\/files\/(.+)$/.exec(s);
  return m && FILE_NAME.test(m[1]) ? s : null;
}

export type RecordingResult = { ok: true; mediaUrl: string; kind: "VOICE" | "VIDEO"; analysis: Analysis } | { ok: false };

/**
 * Step one of a recorded report: keep the voice note or video, turn speech into
 * text and work out the category. Nothing is created yet; the tenant sees the
 * result and sends it with createRequest.
 */
export async function analyzeRecording(formData: FormData): Promise<RecordingResult> {
  const user = await requireRole("TENANT");
  if (!user.unitId) return { ok: false };
  const media = formData.get("media");
  if (!(media instanceof File) || !media.size) return { ok: false };
  const type = baseType(media.type);
  const kind = type.startsWith("video/") ? "VIDEO" : type.startsWith("audio/") ? "VOICE" : null;
  if (!kind) return { ok: false };
  const mediaUrl = await saveFile(media, { allowVideo: true, allowAudio: true });
  if (!mediaUrl) return { ok: false };
  const frame = formData.get("frame");
  const { locale } = await getI18n();
  const analysis = await analyzeReport(media, frame instanceof File ? frame : null, locale);
  return { ok: true, mediaUrl, kind, analysis };
}

export async function createRequest(formData: FormData) {
  const user = await requireRole("TENANT");
  if (!user.unitId) redirect("/tenant");
  const unit = await db.unit.findUniqueOrThrow({ where: { id: user.unitId } });
  const parsed = RequestSchema.safeParse({
    category: formData.get("category"),
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    priority: formData.get("priority") ?? "NORMAL",
    reportedBy: formData.get("reportedBy") || undefined,
  });
  if (!parsed.success) redirect(formData.get("reportedBy") ? "/tenant?error=1" : "/tenant/new?error=1");
  const recorded = savedUrl(formData.get("savedMedia"));
  const photoUrls = [...(recorded ? [recorded] : []), ...(await saveFiles(formData.getAll("photos"), { allowVideo: true, max: 6 }))];
  const job = await createJob({
    type: jobTypeFor(parsed.data.category),
    category: parsed.data.category,
    reportedBy: recorded ? parsed.data.reportedBy : null,
    title: parsed.data.title,
    description: parsed.data.description,
    priority: parsed.data.priority,
    siteId: unit.siteId,
    unitId: unit.id,
    requesterId: user.id,
    source: "REQUEST",
    photoUrls,
    actorId: user.id,
  });
  redirect(`/tenant/requests/${job.id}?sent=1`);
}

export async function rateJob(formData: FormData) {
  const user = await requireRole("TENANT");
  const jobId = String(formData.get("jobId"));
  const rating = Math.min(5, Math.max(1, Number(formData.get("rating")) || 0));
  const note = String(formData.get("note") ?? "").slice(0, 500) || null;
  await db.job.update({
    where: { id: jobId, requesterId: user.id, status: "COMPLETED" },
    data: { rating, ratingNote: note, events: { create: { action: "RATED", actorId: user.id, note: `${rating}/5` } } },
  });
  revalidatePath(`/tenant/requests/${jobId}`);
}
