import "server-only";
// One notification service for every channel. In the MVP:
//  - IN_APP: stored in the Notification table, shown in each portal
//  - EMAIL:  sent through Resend when RESEND_API_KEY is set, else printed to the console
//  - WHATSAPP: used only for payment reminders (job alerts come in phase 2).
//    and sign-in codes. In console mode it prints the message; with
//    WHATSAPP_TOKEN and WHATSAPP_PHONE_ID set it calls the Meta WhatsApp
//    Cloud API with an approved template.
import { db } from "./db";

export type Channel = "IN_APP" | "EMAIL" | "WHATSAPP";

type Result = { ok: boolean; detail?: string };

const consoleMode = () => (process.env.MESSAGING_MODE ?? "console") === "console";

export async function notifyInApp(userId: string, kind: string, title: string, body: string, link?: string) {
  await db.notification.create({ data: { userId, kind, title, body, link } });
  return { ok: true } satisfies Result;
}

/**
 * Email through Resend (https://resend.com) when RESEND_API_KEY is set, otherwise printed
 * to the console. EMAIL_FROM sets the sender; until a domain is verified in Resend, the
 * default onboarding@resend.dev can only deliver to the Resend account's own email.
 */
export async function sendEmail(to: string, subject: string, body: string): Promise<Result> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`[email] to=${to} subject=${subject}\n${body}`);
    return { ok: true, detail: "console" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "Ameen <onboarding@resend.dev>", to: [to], subject, text: body }),
    });
    if (!res.ok) {
      const detail = `${res.status} ${await res.text()}`;
      console.error(`[email] failed to=${to}: ${detail}`);
      return { ok: false, detail };
    }
    return { ok: true };
  } catch (e) {
    console.error(`[email] failed to=${to}:`, e);
    return { ok: false, detail: String(e) };
  }
}

const GRAPH_VERSION = "v21.0";
const whatsAppReady = () => !consoleMode() && !!process.env.WHATSAPP_TOKEN && !!process.env.WHATSAPP_PHONE_ID;

/** POST one template message to the Meta WhatsApp Cloud API. */
async function postWhatsAppTemplate(to: string, name: string, language: string, components: unknown[]): Promise<Result> {
  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: to.replace("+", ""),
        type: "template",
        template: { name, language: { code: language }, components },
      }),
    });
    if (!res.ok) {
      const detail = `${res.status} ${await res.text()}`;
      console.error(`[whatsapp] failed to=${to} template=${name}: ${detail}`);
      return { ok: false, detail };
    }
    return { ok: true };
  } catch (e) {
    console.error(`[whatsapp] failed to=${to} template=${name}:`, e);
    return { ok: false, detail: String(e) };
  }
}

export async function sendWhatsApp(
  to: string,
  text: string,
  template?: { name: string; language: string; params: string[] },
): Promise<Result> {
  if (!whatsAppReady()) {
    console.log(`[whatsapp] to=${to}\n${text}`);
    return { ok: true, detail: "console" };
  }
  // Business-initiated messages must use a template approved in Meta Business Manager.
  return postWhatsAppTemplate(to, template?.name ?? "payment_reminder", template?.language ?? "ar", [
    { type: "body", parameters: (template?.params ?? []).map((p) => ({ type: "text", text: p })) },
  ]);
}

/**
 * Sign-in codes. Sent on WhatsApp with an approved Authentication template
 * (WHATSAPP_OTP_TEMPLATE, default "ameen_login_code", with a copy-code button)
 * when WhatsApp is set up and MESSAGING_MODE is not "console"; otherwise printed
 * to the console. The code is passed to both the body and the button, as Meta requires.
 */
export async function sendOtp(phone: string, code: string, locale: string): Promise<Result> {
  if (!whatsAppReady()) {
    const text = locale === "ar" ? `رمز الدخول إلى أمين: ${code}` : `Your Ameen sign-in code: ${code}`;
    console.log(`[otp] ${phone}: ${text}`);
    return { ok: true, detail: "console" };
  }
  return postWhatsAppTemplate(phone, process.env.WHATSAPP_OTP_TEMPLATE ?? "ameen_login_code", locale === "ar" ? "ar" : "en", [
    { type: "body", parameters: [{ type: "text", text: code }] },
    { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
  ]);
}
