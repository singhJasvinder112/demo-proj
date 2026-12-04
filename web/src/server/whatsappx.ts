import { waxConfig } from "./config";

// WhatsAppX (https://whatsappx.si) client: send a text, and listen to the
// workspace's live event stream for new inbound messages.

async function req<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const c = waxConfig();
  const r = await fetch(c.base + path, {
    method,
    headers: { Authorization: `Bearer ${c.key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`WhatsAppX ${method} ${path} → ${r.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

/** Sends a WhatsApp text to an E.164 phone. Opens the chat if it doesn't exist yet. */
export async function sendText(phone: string, body: string, name?: string): Promise<void> {
  const c = waxConfig();
  await req("POST", "/api/conversations", {
    phone: phone.replace(/^\+/, ""),
    body,
    name: name ?? "",
    ...(c.channelId ? { channel_id: c.channelId } : {}),
  });
}

export async function getConversation(id: string): Promise<{ phone?: string; name?: string } | null> {
  try {
    const r = await req<Record<string, unknown>>("GET", `/api/conversations/${encodeURIComponent(id)}`);
    const conv = (r.conversation ?? r.data ?? r) as Record<string, unknown>;
    return { phone: String(conv.phone ?? ""), name: String(conv.name ?? "") };
  } catch {
    return null;
  }
}

export interface Inbound {
  waId: string;
  conversationId: string;
  phone: string; // digits, may be empty if WhatsApp hides it (LID)
  name: string;
  text: string;
  at: string;
}

/**
 * Keeps an SSE connection to WhatsAppX open and calls onMessage for every new
 * inbound (not from_me) text message. Reconnects with backoff. Returns a stop fn.
 */
export function listen(onMessage: (m: Inbound) => void, onState: (s: { connected: boolean; error?: string }) => void): () => void {
  let stopped = false;
  let ctrl: AbortController | null = null;

  const loop = async () => {
    let backoff = 2000;
    while (!stopped) {
      const c = waxConfig();
      ctrl = new AbortController();
      try {
        const r = await fetch(`${c.base}/api/events`, {
          headers: { Authorization: `Bearer ${c.key}`, Accept: "text/event-stream" },
          signal: ctrl.signal,
          cache: "no-store",
        });
        if (!r.ok || !r.body) throw new Error(`events → ${r.status}`);
        onState({ connected: true });
        backoff = 2000;
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i: number;
          while ((i = buf.indexOf("\n\n")) >= 0) {
            const chunk = buf.slice(0, i);
            buf = buf.slice(i + 2);
            const data = chunk
              .split("\n")
              .filter((l) => l.startsWith("data:"))
              .map((l) => l.slice(5).trimStart())
              .join("\n");
            if (!data) continue;
            try {
              const evt = JSON.parse(data) as { type?: string; payload?: { conversation_id?: string; message?: Record<string, unknown> } };
              if (evt.type !== "message.created") continue;
              const m = evt.payload?.message;
              if (!m || m.from_me) continue;
              const text = String(m.content ?? "").trim();
              if (!text) continue;
              const jid = String(m.sender_jid ?? "");
              onMessage({
                waId: String(m.whatsapp_message_id ?? m.id ?? ""),
                conversationId: String(evt.payload?.conversation_id ?? m.conversation_id ?? ""),
                phone: jid.endsWith("@s.whatsapp.net") ? jid.split("@")[0].split(":")[0] : "",
                name: String(m.sender_name ?? ""),
                text,
                at: String(m.timestamp ?? new Date().toISOString()),
              });
            } catch {
              /* ignore malformed event */
            }
          }
        }
        throw new Error("stream closed");
      } catch (e) {
        if (stopped) return;
        onState({ connected: false, error: e instanceof Error ? e.message : String(e) });
        await new Promise((res) => setTimeout(res, backoff));
        backoff = Math.min(backoff * 2, 60_000);
      }
    }
  };
  void loop();
  return () => {
    stopped = true;
    ctrl?.abort();
  };
}
