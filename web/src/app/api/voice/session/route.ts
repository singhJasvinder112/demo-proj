import { engine } from "@/server/engine";
import { llmEnabled } from "@/server/llm";
import { realtimeTools, voicePrompt } from "@/server/sia-tools";

// Starts a voice call with Sia: asks OpenAI Realtime for a short-lived key that
// carries Sia's instructions (full overview of the owner's world) and tools.
// The browser then talks to OpenAI directly over WebRTC; the real API key never leaves the server.

const sameOrigin = (req: Request) => {
  const o = req.headers.get("origin");
  return !o || new URL(o).host === req.headers.get("host");
};

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  if (!llmEnabled()) return Response.json({ error: "AI key not set on the server" }, { status: 503 });
  const model = (process.env.OPENAI_REALTIME_MODEL ?? "").trim() || "gpt-realtime";
  const r = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    headers: { Authorization: `Bearer ${(process.env.OPENAI_API_KEY ?? "").trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      expires_after: { anchor: "created_at", seconds: 600 },
      session: {
        type: "realtime",
        model,
        instructions: voicePrompt(engine().snapshot()),
        tools: realtimeTools(),
        tool_choice: "auto",
        audio: {
          input: { transcription: { model: "gpt-4o-transcribe", language: "en", prompt: "The speaker mixes Hindi and English (Hinglish). Always write Hindi words in Roman/Latin letters, never Devanagari or Urdu script. Example: aaj kal ki meetings kaun kaun si hain, Rahul ko WhatsApp bhejo, approve karo." }, turn_detection: { type: "semantic_vad" }, noise_reduction: { type: "near_field" } },
          output: { voice: (process.env.OPENAI_VOICE ?? "").trim() || "marin" },
        },
      },
    }),
    cache: "no-store",
  });
  const d = (await r.json().catch(() => ({}))) as { value?: string; error?: { message?: string } };
  if (!r.ok || !d.value) {
    console.error("[sia] realtime session failed", r.status, JSON.stringify(d).slice(0, 300));
    return Response.json({ error: d.error?.message ?? `could not start the voice call (${r.status})` }, { status: 502 });
  }
  return Response.json({ key: d.value, model });
}
