import { after } from "next/server";
import { handleMessage, messagesIn, validSignature } from "@/lib/whatsapp";

// Meta WhatsApp Cloud API webhook. Set the callback URL to
// <APP_URL>/api/whatsapp/webhook and the verify token to WHATSAPP_VERIFY_TOKEN.

// Meta checks the URL once when the webhook is set up.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === token) {
    return new Response(q.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

// Incoming messages. Answer Meta right away and do the slow part (download,
// speech to text, AI) afterwards, so Meta doesn't time out and resend.
export async function POST(req: Request) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get("x-hub-signature-256"))) return new Response("Bad signature", { status: 401 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  const messages = messagesIn(body);
  if (messages.length) {
    after(async () => {
      for (const m of messages) {
        try {
          await handleMessage(m);
        } catch (e) {
          console.error("[whatsapp] message failed", m.id, e);
        }
      }
    });
  }
  return Response.json({ ok: true });
}
