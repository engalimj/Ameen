import "server-only";
// Ameen's WhatsApp maintenance agent. Meta's WhatsApp Cloud API posts each
// message to /api/whatsapp/webhook (the admin simulator calls handleMessage
// directly). A message opens or continues a conversation:
//
//   1. Voice notes and videos are turned into text (ElevenLabs Scribe), photos
//      are kept for the agent to look at.
//   2. The agent (src/lib/agent.ts) asks one clarifying question, or diagnoses:
//      the likely causes, how each is fixed and what the person can do
//      themselves. Replies follow the language the person wrote in.
//   3. The labor and materials it picked are priced from the price list
//      (src/lib/pricing.ts) and sent with three buttons: send a technician,
//      I'll fix it myself, talk to someone.
//   4. Only "send a technician" creates the job; it is assigned automatically
//      to the right technician (area and skill) and the person gets the name
//      and time. Dangerous situations skip the price and become an urgent job
//      at once.
//
// Every message in and out is stored (Conversation, ChatMessage) for the
// admin's view at /admin/whatsapp.
import { createHmac, timingSafeEqual } from "crypto";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { createJob } from "./jobs";
import { readSavedFile, saveFile } from "./storage";
import { normalizePhone } from "./phone";
import { notifyInApp } from "./messaging";
import { transcribe } from "./ai";
import { runAgent, type AgentResult, type AgentTurn } from "./agent";
import { languageOf } from "./agent-kb";
import { loadCatalog, priceQuote, type Quote } from "./pricing";
import { jobTypeFor, isCategory } from "./categories";
import { baseType } from "./media";

const GRAPH = "https://graph.facebook.com/v21.0";
const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";
const ACTIVE = ["OPEN", "CLARIFYING", "QUOTED"];
const WINDOW_MS = 24 * 3600_000; // WhatsApp's customer service window; a quiet conversation older than this starts over
const MAX_QUESTIONS = 2;

/** Checks Meta's X-Hub-Signature-256 header against WHATSAPP_APP_SECRET. */
export function validSignature(raw: string, header: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production"; // never accept unsigned posts in production
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const got = Buffer.from(header.slice(7));
  return got.length === expected.length && timingSafeEqual(got, expected);
}

const live = () => (process.env.MESSAGING_MODE ?? "console") !== "console" && !!process.env.WHATSAPP_TOKEN && !!process.env.WHATSAPP_PHONE_ID;

/** Send to the Cloud API. Free-form messages are allowed because the person wrote to us in the last 24 hours. */
async function post(payload: Record<string, unknown>) {
  if (!live()) {
    console.log("[whatsapp out]", JSON.stringify(payload));
    return;
  }
  const res = await fetch(`${GRAPH}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
  });
  if (!res.ok) console.error("[whatsapp out] failed", res.status, (await res.text()).slice(0, 300));
}

type Button = { id: string; title: string };

/** Send a text (and optionally up to 3 reply buttons) and keep a copy in the conversation. */
async function send(conv: { id: string; phone: string }, text: string, buttons?: Button[]) {
  const to = conv.phone.replace("+", "");
  await db.chatMessage.create({
    data: { conversationId: conv.id, direction: "OUT", kind: buttons ? "BUTTONS" : "TEXT", body: text, buttons: buttons ? JSON.stringify(buttons) : null },
  });
  if (buttons) {
    await post({
      to,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: text.slice(0, 1024) },
        action: { buttons: buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id, title: b.title.slice(0, 20) } })) },
      },
    });
  } else {
    await post({ to, type: "text", text: { body: text.slice(0, 4096) } });
  }
}

/** Downloads a media file a person sent (two steps: look up its URL, then fetch it with the token). */
async function downloadMedia(mediaId: string): Promise<File | null> {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) return null;
  try {
    const meta = await fetch(`${GRAPH}/${mediaId}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!meta.ok) throw new Error(`media lookup ${meta.status}`);
    const { url, mime_type } = (await meta.json()) as { url: string; mime_type: string };
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`media download ${res.status}`);
    return new File([await res.arrayBuffer()], `whatsapp-${mediaId}`, { type: baseType(mime_type) });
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
  interactive?: { type: string; button_reply?: { id: string; title: string } };
};

export function messagesIn(body: unknown): WaMessage[] {
  const b = body as { entry?: { changes?: { value?: { messages?: WaMessage[] } }[] }[] } | null;
  return (b?.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => c.value?.messages ?? []));
}

const T = {
  ar: {
    unknown: "مرحبًا، هذا رقم أمين لبلاغات الصيانة. رقمك غير مسجل لدينا كمستأجر. تواصل مع إدارة المجمع لإضافتك.",
    help: "أهلًا {name}، معك أمين. أرسل رسالة صوتية أو صورة أو فيديو قصير للمشكلة (مثل: المكيف ما يبرد، تسريب تحت المغسلة)، وأشخّصها لك وأعطيك الحل وتكلفة تقريبية.",
    failed: "عذرًا، ما قدرنا نستلم الملف. أعد إرساله أو اكتب المشكلة في رسالة.",
    working: "وصلتنا رسالتك، لحظات وأرد عليك بالتشخيص.",
    lang: "ar",
    cause: "*التشخيص المبدئي:* {cause}",
    causes: "*الأسباب المحتملة:*",
    causeFix: "الحل: {fix}",
    causeDiy: "تقدر بنفسك: {diy}",
    causeTech: "يحتاج فني.",
    safe: "*سوّها الحين:*",
    fix: "*وش بيسوي الفني:*",
    choose: "تقدر تجرب الحلول اللي تقدر عليها بنفسك، أو نرسل لك فني.",
    unsure: "ما قدرت أحدد السبب من الرسالة بدقة. الأفضل زيارة معاينة يشوف فيها الفني المشكلة ويحدد السبب والحل، والتكلفة التقريبية تحت. ولو تقدر ترسل صورة أو فيديو قصير يوضح المشكلة أكثر، أرسله وأحاول أشخّصها.",
    total: "*التكلفة التقريبية: {min} - {max} ريال*",
    labor: "أجرة اليد ({name}): {min} - {max} ريال",
    materials: "المواد: {min} - {max} ريال",
    noMaterials: "المواد: غالبًا ما يحتاج مواد",
    item: "• {name} × {qty}",
    final: "السعر النهائي يحدده الفني بعد المعاينة، ولو زاد عن التقدير نستأذنك قبل.",
    placeholder: "(أسعار المواد مبدئية للتجربة)",
    ask: "نرسل لك فني؟",
    btnYes: "أرسلوا فني",
    btnNo: "أصلحه بنفسي",
    btnHuman: "كلّم موظف",
    declined: "تمام، بالتوفيق. لو ما ضبطت معك أرسل لنا هنا في أي وقت ونرسل لك فني.",
    handoff: "حوّلنا محادثتك لفريق أمين، وبيرد عليك موظف قريبًا.",
    danger: "*انتبه، هذه حالة قد تكون خطرة:*",
    dangerDefault: "1. افصل الكهرباء أو أغلق محبس الماء الرئيسي إن أمكن بأمان.\n2. ابتعد عن المكان ولا تلمس أي أسلاك أو مياه قريبة من الكهرباء.\n3. عند وجود دخان أو حريق اتصل بالدفاع المدني 998.",
    expired: "هذا العرض انتهى. أرسل المشكلة من جديد ونرد عليك.",
    received: "تم رفع طلبك رقم {number}: {title} ({category}).",
    assigned: "الفني {worker} بيجيك {when}.",
    waiting: "فريق أمين بيحدد الفني والموعد قريبًا ونبلغك.",
    urgent: "صنّفناه عاجلًا.",
    follow: "تابع الطلب: {link}",
    voiceTitle: "بلاغ صوتي",
    yes: /^(نعم|ايه|إيه|اي|أي|ايوه|إيوه|اوكي|أوكي|تمام|موافق|ارسلوا|أرسلوا|ارسل|أرسل|yes|ok|okay|sure)(?=$|[\s.!،,])/i,
    no: /^(لا|لأ|مو لازم|no)(?=$|[\s.!،,])/i,
    category: { AC: "تكييف", PLUMBING: "سباكة", ELECTRICAL: "كهرباء", CLEANING: "نظافة", OTHER: "صيانة عامة" },
  },
  en: {
    unknown: "Hello, this is Ameen's maintenance line. Your number isn't registered as a tenant. Please ask your building management to add you.",
    help: "Hi {name}, this is Ameen. Send a voice note, photo or short video of the problem (for example: the AC isn't cooling, a leak under the sink), and I'll diagnose it and give you the fix and an approximate cost.",
    failed: "Sorry, we couldn't receive that file. Please send it again or type the problem in a message.",
    working: "Got your message. One moment while I look at it.",
    lang: "en",
    cause: "*Likely cause:* {cause}",
    causes: "*Likely causes:*",
    causeFix: "Fix: {fix}",
    causeDiy: "You can: {diy}",
    causeTech: "Needs a technician.",
    safe: "*Do this now:*",
    fix: "*What the technician will do:*",
    choose: "You can try the fixes you're able to do yourself, or we can send a technician.",
    unsure: "I couldn't pin down the cause from the message. An inspection visit is best: the technician finds the cause and the fix, and the approximate cost is below. If you can send a photo or short video that shows the problem more clearly, send it and I'll try to diagnose it.",
    total: "*Approximate cost: SAR {min} - {max}*",
    labor: "Labor ({name}): SAR {min} - {max}",
    materials: "Materials: SAR {min} - {max}",
    noMaterials: "Materials: probably none needed",
    item: "• {name} × {qty}",
    final: "The technician confirms the final price on site; if it is higher than this estimate, we ask you first.",
    placeholder: "(material prices are trial estimates)",
    ask: "Shall we send a technician?",
    btnYes: "Send a technician",
    btnNo: "I'll fix it myself",
    btnHuman: "Talk to someone",
    declined: "All right, good luck. If it doesn't work out, message us here any time and we'll send a technician.",
    handoff: "We've passed your conversation to the Ameen team; someone will reply shortly.",
    danger: "*Careful, this may be dangerous:*",
    dangerDefault: "1. Switch off the power or close the main water valve if you can do it safely.\n2. Keep away and don't touch wires or water near electrics.\n3. If there is smoke or fire, call Civil Defense on 998.",
    expired: "This estimate has expired. Send the problem again and we'll reply.",
    received: "Your request #{number} is logged: {title} ({category}).",
    assigned: "Technician {worker} will come {when}.",
    waiting: "The Ameen team will choose a technician and a time shortly and let you know.",
    urgent: "We've marked it urgent.",
    follow: "Follow it here: {link}",
    voiceTitle: "Voice report",
    yes: /^(yes|ok|okay|sure|please|send)\b/i,
    no: /^(no|no thanks|not now)\b/i,
    category: { AC: "AC", PLUMBING: "Plumbing", ELECTRICAL: "Electrical", CLEANING: "Cleaning", OTHER: "General maintenance" },
  },
};
type Strings = (typeof T)["ar"];

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const sar = (halalas: number) => String(Math.round(halalas / 100));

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

/** The diagnosis message: the likely causes, how each is fixed, and what the person can do themselves. */
export function diagnosisText(a: AgentResult, s: Strings) {
  const parts: string[] = [];
  if (a.safeSteps.length) parts.push([s.safe, ...a.safeSteps.map((x) => `• ${x}`)].join("\n"));
  if (a.causes.length) {
    const items = a.causes.map((c, i) =>
      [`${i + 1}. *${c.cause}*`, fill(s.causeFix, { fix: c.fix }), c.diy ? fill(s.causeDiy, { diy: c.diy }) : s.causeTech].join("\n"),
    );
    parts.push([s.causes, ...items].join("\n\n"));
    if (a.causes.some((c) => c.diy)) parts.push(s.choose);
  } else {
    if (a.cause) parts.push(fill(s.cause, { cause: a.cause }));
    if (a.fix.length) parts.push([s.fix, ...a.fix.map((x, i) => `${i + 1}. ${x}`)].join("\n"));
    if (!a.cause && !a.fix.length) parts.push(s.unsure);
  }
  return parts.join("\n\n");
}

/** The price message that goes with the buttons (WhatsApp limits it to 1024 characters). */
export function quoteText(q: Quote, s: Strings, locale: string) {
  const name = (x: { ar: string; en: string }) => (locale === "en" ? x.en : x.ar);
  const lines = [fill(s.total, { min: sar(q.min), max: sar(q.max) })];
  if (q.labor) lines.push(fill(s.labor, { name: name(q.labor), min: sar(q.labor.min), max: sar(q.labor.max) }));
  if (q.materials.length) {
    lines.push(fill(s.materials, { min: sar(q.materialsMin), max: sar(q.materialsMax) }));
    for (const m of q.materials) lines.push(fill(s.item, { name: name(m), qty: m.qty }));
  } else lines.push(s.noMaterials);
  lines.push("", s.final);
  if (q.placeholder) lines.push(s.placeholder);
  lines.push("", s.ask);
  return lines.join("\n").slice(0, 1024);
}

type Tenant = NonNullable<Awaited<ReturnType<typeof findTenant>>>;

async function findTenant(phone: string | null) {
  if (!phone) return null;
  const user = await db.user.findUnique({ where: { phone }, include: { unit: true } });
  return user && user.role === "TENANT" && user.active && user.unit ? user : null;
}

async function openConversation(phone: string, userId: string | null, locale: string) {
  const recent = await db.conversation.findFirst({
    where: { phone, status: { in: ACTIVE }, updatedAt: { gt: new Date(Date.now() - WINDOW_MS) } },
    orderBy: { updatedAt: "desc" },
  });
  return recent ?? db.conversation.create({ data: { phone, userId, locale } });
}

/** Rebuild what the agent needs from the stored messages: the words said, and the latest photos. */
async function history(conversationId: string) {
  const msgs = await db.chatMessage.findMany({ where: { conversationId }, orderBy: { createdAt: "asc" } });
  const turns: AgentTurn[] = [];
  const imageUrls: string[] = [];
  for (const m of msgs) {
    if (m.direction === "IN") {
      if (m.kind === "IMAGE" && m.mediaUrl) imageUrls.push(m.mediaUrl);
      const label = m.kind === "IMAGE" ? "[photo]" : m.kind === "AUDIO" ? "[voice note]" : m.kind === "VIDEO" ? "[video]" : "";
      const text = [label, m.body].filter(Boolean).join(" ");
      if (text) turns.push({ from: "customer", text });
    } else if (m.kind === "TEXT" || m.kind === "BUTTONS") {
      turns.push({ from: "ameen", text: m.body });
    }
  }
  const images = (await Promise.all(imageUrls.slice(-3).map(readSavedFile))).filter((f): f is File => !!f);
  return { turns, images, mediaUrls: msgs.filter((m) => m.direction === "IN" && m.mediaUrl).map((m) => m.mediaUrl!), msgs };
}

async function notifyAdmins(title: { ar: string; en: string }, body: string, link: string) {
  const admins = await db.user.findMany({ where: { role: "ADMIN", active: true } });
  for (const a of admins) await notifyInApp(a.id, "WHATSAPP", a.locale === "en" ? title.en : title.ar, body, link);
}

/** Create the job for a conversation (after "send a technician", or at once for danger) and tell the person. */
async function createJobFor(conv: { id: string; phone: string }, tenant: Tenant, a: AgentResult, quote: Quote | null, s: Strings) {
  const { turns, mediaUrls, msgs } = await history(conv.id);
  const said = turns.filter((t) => t.from === "customer").map((t) => t.text).join("\n");
  const firstMedia = msgs.find((m) => m.direction === "IN" && (m.kind === "AUDIO" || m.kind === "VIDEO"));
  const category = isCategory(a.category) ? a.category : "OTHER";
  const urgent = a.action === "DANGER" || a.urgent;
  const job = await createJob({
    type: jobTypeFor(category),
    category,
    reportedBy: firstMedia ? (firstMedia.kind === "VIDEO" ? "VIDEO" : "VOICE") : null,
    title: (a.title || said.slice(0, 80) || s.voiceTitle).slice(0, 120),
    description: [said, a.causes?.length ? a.causes.map((c) => `• ${c.cause}`).join("\n") : a.cause].filter(Boolean).join("\n\n") || undefined,
    priority: urgent ? "URGENT" : "NORMAL",
    siteId: tenant.unit!.siteId,
    unitId: tenant.unit!.id,
    requesterId: tenant.id,
    source: "REQUEST",
    photoUrls: mediaUrls,
    actorId: tenant.id,
  });
  await db.job.update({ where: { id: job.id }, data: { estimate: JSON.stringify({ cause: a.cause, fix: a.causes?.length ? a.causes.map((c) => `${c.cause}: ${c.fix}`) : a.fix, quote }) } });
  await db.conversation.update({ where: { id: conv.id }, data: { status: "CONFIRMED", jobId: job.id } });
  const worker = job.assigneeId ? await db.user.findUnique({ where: { id: job.assigneeId } }) : null;
  const lines = [
    fill(s.received, { number: job.number, title: job.title, category: s.category[category] }),
    worker && job.scheduledFor ? fill(s.assigned, { worker: worker.name, when: when(job.scheduledFor, s.lang) }) : s.waiting,
    job.priority === "URGENT" ? s.urgent : "",
    fill(s.follow, { link: `${appUrl()}/tenant/requests/${job.id}` }),
  ];
  await send(conv, lines.filter(Boolean).join("\n"));
  return job;
}

/** A tap on one of the three buttons. The id is "<action>:<conversation id>". */
async function handleButton(phone: string, buttonId: string, title: string, tenant: Tenant, s: Strings) {
  const [action, convId] = buttonId.split(":");
  const conv = convId ? await db.conversation.findUnique({ where: { id: convId } }) : null;
  if (!conv || conv.phone !== phone) return;
  await db.chatMessage.create({ data: { conversationId: conv.id, direction: "IN", kind: "BUTTON_REPLY", body: title } });
  if (conv.status !== "QUOTED" || !conv.analysis) return send(conv, s.expired);
  if (action === "c") return createJobFor(conv, tenant, JSON.parse(conv.analysis), conv.quote ? JSON.parse(conv.quote) : null, s);
  if (action === "d") {
    await db.conversation.update({ where: { id: conv.id }, data: { status: "DECLINED" } });
    return send(conv, s.declined);
  }
  if (action === "h") return handOff(conv, tenant, s);
}

async function handOff(conv: { id: string; phone: string }, tenant: Tenant, s: Strings) {
  await db.conversation.update({ where: { id: conv.id }, data: { status: "HANDOFF" } });
  await notifyAdmins({ ar: "واتساب: عميل يطلب موظفًا", en: "WhatsApp: a customer asks for a person" }, `${tenant.name} (${conv.phone})`, `/admin/whatsapp?c=${conv.id}`);
  return send(conv, s.handoff);
}

/**
 * Handle one incoming WhatsApp message. Safe to call twice for the same message.
 * `media` lets the admin simulator pass a file directly instead of a Meta media id.
 */
export async function handleMessage(msg: WaMessage, opts: { media?: File } = {}) {
  try {
    await db.inboundMessage.create({ data: { id: msg.id, fromPhone: msg.from } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return; // already handled
    throw e;
  }
  const phone = normalizePhone(`+${msg.from}`);
  const tenant = await findTenant(phone);
  const locale: "ar" | "en" = tenant?.locale === "en" ? "en" : "ar";
  let s = T[locale];
  if (!phone) return;
  if (!tenant) {
    const conv = await openConversation(phone, null, locale);
    await db.chatMessage.create({ data: { conversationId: conv.id, direction: "IN", kind: "TEXT", body: msg.text?.body ?? `[${msg.type}]` } });
    await db.conversation.update({ where: { id: conv.id }, data: { status: "CLOSED" } });
    return send(conv, s.unknown);
  }

  if (msg.type === "interactive" && msg.interactive?.button_reply) {
    const b = msg.interactive.button_reply;
    return handleButton(phone, b.id, b.title, tenant, T[languageOf(b.title) ?? locale]);
  }

  const conv = await openConversation(phone, tenant.id, locale);
  const name = tenant.name.split(" ")[0];

  // 1. Store what they sent, as words where possible.
  const mediaId = msg.audio?.id ?? msg.video?.id ?? msg.image?.id;
  const kind = msg.audio ? "AUDIO" : msg.video ? "VIDEO" : msg.image ? "IMAGE" : "TEXT";
  let body = (msg.text?.body ?? msg.video?.caption ?? msg.image?.caption ?? "").trim().slice(0, 1000);
  let mediaUrl: string | null = null;
  if (mediaId || opts.media) {
    const file = opts.media ?? (mediaId ? await downloadMedia(mediaId) : null);
    mediaUrl = file ? await saveFile(file, { allowVideo: true, allowAudio: true }) : null;
    if (!file || !mediaUrl) return send(conv, s.failed);
    if (kind === "AUDIO" || kind === "VIDEO") {
      await send(conv, s.working);
      body = [body, await transcribe(file)].filter(Boolean).join("\n");
    }
  }
  await db.chatMessage.create({ data: { conversationId: conv.id, direction: "IN", kind, body, mediaUrl } });

  // Reply in the language they wrote in (a tenant whose app is in English may still write Arabic).
  const { turns, images } = await history(conv.id);
  const lang = languageOf(body) ?? languageOf(turns.filter((t) => t.from === "customer").map((t) => t.text).join(" ")) ?? locale;
  s = T[lang];

  // 2. A typed yes or no answers the price we just sent.
  if (conv.status === "QUOTED" && conv.analysis && kind === "TEXT") {
    if (s.yes.test(body)) return createJobFor(conv, tenant, JSON.parse(conv.analysis), conv.quote ? JSON.parse(conv.quote) : null, s);
    if (s.no.test(body)) {
      await db.conversation.update({ where: { id: conv.id }, data: { status: "DECLINED" } });
      return send(conv, s.declined);
    }
  }

  // 3. Ask the agent.
  const catalog = await loadCatalog();
  const a = await runAgent({ turns, images, locale: lang, canAsk: conv.questions < MAX_QUESTIONS, catalog });

  if (a.action === "OFF_TOPIC") return send(conv, a.reply || fill(s.help, { name }));
  if (a.action === "ASK" && a.reply) {
    await db.conversation.update({ where: { id: conv.id }, data: { status: "CLARIFYING", questions: { increment: 1 } } });
    return send(conv, a.reply);
  }
  if (a.action === "DANGER") {
    await send(conv, [s.danger, a.reply || s.dangerDefault].join("\n"));
    await db.conversation.update({ where: { id: conv.id }, data: { analysis: JSON.stringify(a) } });
    return createJobFor(conv, tenant, a, null, s);
  }

  // 4. Diagnosis, then the price with the three buttons.
  const quote = priceQuote(catalog, a.labor, a.materials);
  await db.conversation.update({ where: { id: conv.id }, data: { status: "QUOTED", analysis: JSON.stringify(a), quote: JSON.stringify(quote) } });
  const diagnosis = diagnosisText(a, s);
  if (diagnosis) await send(conv, diagnosis);
  await send(conv, quoteText(quote, s, lang), [
    { id: `c:${conv.id}`, title: s.btnYes },
    { id: `d:${conv.id}`, title: s.btnNo },
    { id: `h:${conv.id}`, title: s.btnHuman },
  ]);
}

/** A message from the Ameen team in a conversation (after a hand-off), from /admin/whatsapp. */
export async function staffReply(conversationId: string, text: string) {
  const conv = await db.conversation.findUnique({ where: { id: conversationId } });
  if (!conv || !text.trim()) return;
  if (Date.now() - conv.updatedAt.getTime() > WINDOW_MS) return; // outside the 24-hour window only templates may be sent
  await send(conv, text.trim());
  await db.conversation.update({ where: { id: conv.id }, data: { updatedAt: new Date() } });
}
