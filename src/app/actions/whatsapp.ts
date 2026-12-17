"use server";
import { randomBytes } from "crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { handleMessage, staffReply, type WaMessage } from "@/lib/whatsapp";
import { normalizePhone } from "@/lib/phone";
import { baseType } from "@/lib/media";
import { sarToHalalas } from "@/lib/money";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/**
 * The simulator on /admin/whatsapp: send a message as if it came from a phone,
 * through exactly the same code as a real WhatsApp message (replies are shown
 * on the page; with MESSAGING_MODE=live they also go to that phone).
 */
export async function simulateAction(formData: FormData) {
  await requireRole("ADMIN");
  const phone = normalizePhone(str(formData, "phone"));
  if (!phone) redirect("/admin/whatsapp?error=phone");
  const from = phone.replace("+", "");
  const id = `sim-${randomBytes(8).toString("hex")}`;
  const [button, buttonTitle = ""] = str(formData, "button").split("|");
  const file = formData.get("file");
  const media = file instanceof File && file.size > 0 ? file : undefined;
  const text = str(formData, "text");
  let msg: WaMessage;
  if (button) {
    msg = { id, from, type: "interactive", interactive: { type: "button_reply", button_reply: { id: button, title: buttonTitle } } };
  } else if (media) {
    const type = baseType(media.type);
    const kind = type.startsWith("audio/") ? "audio" : type.startsWith("video/") ? "video" : "image";
    msg = { id, from, type: kind, [kind]: { id: "sim", caption: text || undefined } } as WaMessage;
  } else {
    if (!text) redirect(`/admin/whatsapp?phone=${encodeURIComponent(phone)}`);
    msg = { id, from, type: "text", text: { body: text } };
  }
  await handleMessage(msg, { media });
  const conv = await db.conversation.findFirst({ where: { phone }, orderBy: { updatedAt: "desc" } });
  redirect(`/admin/whatsapp?phone=${encodeURIComponent(phone)}${conv ? `&c=${conv.id}` : ""}`);
}

/** The Ameen team answers a conversation itself (after "talk to someone"). */
export async function staffReplyAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = str(formData, "conversationId");
  await staffReply(id, str(formData, "text"));
  revalidatePath("/admin/whatsapp");
  redirect(`/admin/whatsapp?c=${id}`);
}

/** Update one price on /admin/prices (labor or material); marks it checked today. */
export async function updatePriceAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = str(formData, "id");
  const min = sarToHalalas(str(formData, "min"));
  const max = sarToHalalas(str(formData, "max"));
  if (!id || !str(formData, "min") || !str(formData, "max") || max < min) redirect("/admin/prices?error=range");
  const data = { minPrice: min, maxPrice: max, source: str(formData, "source") || "MANUAL", sourceUrl: str(formData, "sourceUrl") || null, checkedAt: new Date() };
  if (str(formData, "table") === "labor") await db.laborRate.update({ where: { id }, data });
  else await db.priceItem.update({ where: { id }, data });
  revalidatePath("/admin/prices");
  redirect("/admin/prices?saved=1");
}
