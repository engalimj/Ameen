import "server-only";
// Tenants report problems by sending a voice note, video, photo or text to
// Ameen's WhatsApp number. Meta's WhatsApp Cloud API posts each message to
// /api/whatsapp/webhook; this file turns it into a request the same way the
// tenant portal does (speech to text, category, title, urgency), assigns the
// right technician automatically, and replies on WhatsApp with the request
// number and who is coming.
import { createHmac, timingSafeEqual } from "crypto";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { createJob } from "./jobs";
import { saveFile } from "./storage";
import { normalizePhone } from "./phone";
import { analyzeReport, analyzeText, type Analysis } from "./ai";
import { jobTypeFor } from "./categories";
import { baseType } from "./media";

const GRAPH = "https://graph.facebook.com/v21.0";
const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";
const MIN_TEXT = 12; // shorter texts ("hi", "ok") get instructions instead of a request

/** Checks Meta's X-Hub-Signature-256 header against WHATSAPP_APP_SECRET. */
export function validSignature(raw: string, header: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production"; // never accept unsigned posts in production
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const got = Buffer.from(header.slice(7));
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** A free-form text reply. Allowed because the tenant wrote to us in the last 24 hours. */
export async function replyText(to: string, text: string) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  if ((process.env.MESSAGING_MODE ?? "console") === "console" || !token || !phoneId) {
    console.log(`[whatsapp reply] to=${to}\n${text}`);
    return;
  }
  const res = await fetch(`${GRAPH}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: to.replace("+", ""), type: "text", text: { body: text } }),
  });
  if (!res.ok) console.error("[whatsapp reply] failed", res.status, (await res.text()).slice(0, 300));
}

/** Downloads a media file a tenant sent (two steps: look up its URL, then fetch it with the token). */
async function downloadMedia(mediaId: string): Promise<File | null> {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) return null;
  try {
    const meta = await fetch(`${GRAPH}/${mediaId}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!meta.ok) throw new Error(`media lookup ${meta.status}`);
    const { url, mime_type } = (await meta.json()) as { url: string; mime_type: string };
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`media download ${res.status}`);
    const type = baseType(mime_type);
    return new File([await res.arrayBuffer()], `whatsapp-${mediaId}`, { type });
  } catch (e) {
    console.error("[whatsapp] media", e);
    return null;
  }
}

// The parts of a Cloud API webhook message we use.
export type WaMessage = {
  id: string;
  from: string;
  type: string;
  text?: { body: string };
  audio?: { id: string };
  video?: { id: string; caption?: string };
  image?: { id: string; caption?: string };
};

export function messagesIn(body: unknown): WaMessage[] {
  const b = body as { entry?: { changes?: { value?: { messages?: WaMessage[] } }[] }[] } | null;
  return (b?.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => c.value?.messages ?? []));
}

const T = {
  ar: {
    unknown: "مرحبًا، هذا رقم أمين لبلاغات الصيانة. رقمك غير مسجل لدينا كمستأجر. تواصل مع إدارة المجمع لإضافتك.",
    help: "أهلًا {name}. أرسل رسالة صوتية أو فيديو قصير تشرح فيه المشكلة (مثل: المكيف ما يبرد، تسريب في المطبخ)، ونرفع البلاغ ونرسل لك الفني المختص.",
    failed: "عذرًا، لم نتمكن من استلام الملف. أعد إرساله أو اكتب المشكلة في رسالة.",
    received: "وصلنا بلاغك رقم {number}: {title} ({category}).",
    assigned: "تم تعيين الفني {worker} لمراجعة الطلب، والموعد {when}.",
    waiting: "سيحدد فريق أمين الفني والموعد قريبًا ونبلغك.",
    urgent: "صنّفناه عاجلًا.",
    follow: "تابع الطلب: {link}",
    voiceTitle: "بلاغ صوتي",
    videoTitle: "بلاغ بالفيديو",
    photoTitle: "بلاغ بالصور",
    category: { AC: "تكييف", PLUMBING: "سباكة", ELECTRICAL: "كهرباء", CLEANING: "نظافة", OTHER: "صيانة عامة" },
  },
  en: {
    unknown: "Hello, this is Ameen's maintenance line. Your number isn't registered as a tenant. Please ask your building management to add you.",
    help: "Hi {name}. Send a voice note or a short video describing the problem (for example: the AC isn't cooling, a leak in the kitchen), and we'll log it and send the right technician.",
    failed: "Sorry, we couldn't receive that file. Please send it again or type the problem in a message.",
    received: "We got your request #{number}: {title} ({category}).",
    assigned: "Technician {worker} is assigned to check it, on {when}.",
    waiting: "The Ameen team will choose a technician and a time shortly and let you know.",
    urgent: "We've marked it urgent.",
    follow: "Follow it here: {link}",
    voiceTitle: "Voice report",
    videoTitle: "Video report",
    photoTitle: "Photo report",
    category: { AC: "AC", PLUMBING: "Plumbing", ELECTRICAL: "Electrical", CLEANING: "Cleaning", OTHER: "General maintenance" },
  },
};

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

function when(d: Date, locale: string) {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-GB", {
    timeZone: "Asia/Riyadh",
    weekday: "long",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

/** Handle one incoming WhatsApp message. Safe to call twice for the same message. */
export async function handleMessage(msg: WaMessage) {
  try {
    await db.inboundMessage.create({ data: { id: msg.id, fromPhone: msg.from } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return; // already handled
    throw e;
  }
  const phone = normalizePhone(`+${msg.from}`);
  const user = phone ? await db.user.findUnique({ where: { phone }, include: { unit: true } }) : null;
  const tenant = user && user.role === "TENANT" && user.active && user.unit ? user : null;
  const s = T[user?.locale === "en" ? "en" : "ar"];
  if (!tenant) return replyText(msg.from, s.unknown);
  const locale = tenant.locale;
  const name = tenant.name.split(" ")[0];

  let analysis: Analysis;
  let mediaUrls: string[] = [];
  let reportedBy: "VOICE" | "VIDEO" | null = null;
  let fallbackTitle = s.voiceTitle;

  const mediaId = msg.audio?.id ?? msg.video?.id ?? msg.image?.id;
  if (mediaId) {
    const file = await downloadMedia(mediaId);
    const url = file && (await saveFile(file, { allowVideo: true, allowAudio: true }));
    if (!file || !url) return replyText(msg.from, s.failed);
    mediaUrls = [url];
    const caption = msg.video?.caption ?? msg.image?.caption ?? "";
    if (msg.image) {
      fallbackTitle = s.photoTitle;
      analysis = await analyzeText(caption, locale, file);
    } else {
      reportedBy = msg.video ? "VIDEO" : "VOICE";
      fallbackTitle = msg.video ? s.videoTitle : s.voiceTitle;
      analysis = await analyzeReport(file, null, locale);
      if (caption) analysis.transcript = [caption, analysis.transcript].filter(Boolean).join("\n");
    }
  } else if (msg.type === "text" && (msg.text?.body ?? "").trim().length >= MIN_TEXT) {
    analysis = await analyzeText(msg.text!.body.trim().slice(0, 1000), locale, null);
    fallbackTitle = msg.text!.body.trim().slice(0, 80);
  } else {
    return replyText(msg.from, fill(s.help, { name }));
  }

  const title = (analysis.title || fallbackTitle).slice(0, 120);
  const job = await createJob({
    type: jobTypeFor(analysis.category),
    category: analysis.category,
    reportedBy,
    title: title.length >= 3 ? title : fallbackTitle,
    description: analysis.transcript || undefined,
    priority: analysis.urgent ? "URGENT" : "NORMAL",
    siteId: tenant.unit!.siteId,
    unitId: tenant.unit!.id,
    requesterId: tenant.id,
    source: "REQUEST",
    photoUrls: mediaUrls,
    actorId: tenant.id,
  });
  await db.inboundMessage.update({ where: { id: msg.id }, data: { jobId: job.id } });
  const worker = job.assigneeId ? await db.user.findUnique({ where: { id: job.assigneeId } }) : null;
  const lines = [
    fill(s.received, { number: job.number, title: job.title, category: s.category[analysis.category] }),
    worker && job.scheduledFor ? fill(s.assigned, { worker: worker.name, when: when(job.scheduledFor, locale) }) : s.waiting,
    job.priority === "URGENT" ? s.urgent : "",
    fill(s.follow, { link: `${appUrl()}/tenant/requests/${job.id}` }),
  ];
  await replyText(msg.from, lines.filter(Boolean).join("\n"));
}
