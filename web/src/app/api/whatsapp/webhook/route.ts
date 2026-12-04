import { createHmac, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { engine } from "@/server/engine";

// WhatsAppX outbound webhook → Sia.
// Register in WhatsAppX: POST /api/v1/webhooks {"url":"https://<public-host>/api/whatsapp/webhook","generate_token":true}
// Put the returned `secret` in WHATSAPPX_WEBHOOK_SECRET and `token` in WHATSAPPX_WEBHOOK_TOKEN.
// Messages are deduped by id, so this can run alongside the live event stream.

const safeEq = (a: string, b: string) => {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function POST(req: Request) {
  const secret = (process.env.WHATSAPPX_WEBHOOK_SECRET ?? "").trim();
  const token = (process.env.WHATSAPPX_WEBHOOK_TOKEN ?? "").trim();
  if (!secret && !token)
    return Response.json({ error: "webhook not configured" }, { status: 503 });

  const raw = await req.text();
  if (secret) {
    const sig = (req.headers.get("x-hub-signature-256") ?? "").replace(
      /^sha256=/,
      "",
    );
    const want = createHmac("sha256", secret).update(raw).digest("hex");
    if (!sig || !safeEq(sig, want))
      return Response.json({ error: "bad signature" }, { status: 401 });
  }
  if (token) {
    const got =
      req.headers.get("x-webhook-token") ??
      req.headers.get("x-whatsappx-webhook-token") ??
      "";
    if (!safeEq(got, token))
      return Response.json({ error: "bad token" }, { status: 401 });
  }

  let p: Record<string, unknown>;
  try {
    p = JSON.parse(raw);
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  // only new 1:1 text messages from other people
  if (p.event !== "message.inbound" || p.from_me || p.is_group)
    return Response.json({ ok: true, ignored: true });
  const text = String(p.content ?? "").trim();
  if (!text) return Response.json({ ok: true, ignored: true });
  const jid = String(p.sender_jid ?? "");
  const phone =
    String(p.chat_phone ?? "") ||
    (jid.endsWith("@s.whatsapp.net") ? jid.split("@")[0].split(":")[0] : "");

  // after(): keeps working once the response is sent (needed on Vercel)
  after(() =>
    engine()
      .ingestWhatsApp({
        waId: String(p.whatsapp_message_id ?? ""),
        conversationId: String(p.conversation_id ?? ""),
        phone,
        name: String(p.sender_name ?? p.chat_name ?? ""),
        text,
        at: String(p.timestamp ?? new Date().toISOString()),
      })
      .catch((e) => console.error("[sia] webhook inbound failed", e)),
  );
  return Response.json({ ok: true }); // answer fast; Sia handles it in the background
}
