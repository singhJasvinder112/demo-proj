import { agniConfig } from "./config";
import { llmEnabled } from "./llm";
import type { TranscriptLine } from "@/lib/types";

// Agni's own transcript of the *caller's* side is rough on phone-line Hinglish
// ("Dupayer Gigado"). The recording is good, so we re-transcribe it with a
// speech-to-text model that is told the call is Hinglish, and label who spoke.

/** A fresh signed link for a call's recording (needs the API key, so server-only). */
export async function recordingLink(sessionId: string): Promise<string | null> {
  const c = agniConfig();
  const r = await fetch(`${c.base}/api/v1/calling/sessions/${encodeURIComponent(sessionId)}/recording`, {
    headers: { "X-Api-Key": c.key },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const d = (await r.json().catch(() => ({}))) as { recording_url?: string; data?: { recording_url?: string } };
  return r.ok ? (d.recording_url ?? d.data?.recording_url ?? null) : null;
}

/** Returns a cleaner, speaker-labelled transcript, or null when it can't be produced (callers keep Agni's). */
export async function retranscribe(sessionId: string): Promise<TranscriptLine[] | null> {
  if (!llmEnabled()) return null;
  const url = await recordingLink(sessionId);
  if (!url) return null;
  const audio = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
  if (!audio.ok) return null;
  const blob = await audio.blob();
  if (blob.size > 24 * 1024 * 1024) return null; // API upload limit

  const form = new FormData();
  form.append("file", blob, "call.ogg");
  form.append("model", "gpt-4o-transcribe-diarize");
  form.append("response_format", "diarized_json");
  form.append("chunking_strategy", "auto");
  form.append("language", "en"); // keeps Hindi words in Roman letters
  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${(process.env.OPENAI_API_KEY ?? "").trim()}` },
    body: form,
    signal: AbortSignal.timeout(120_000),
  });
  if (!r.ok) return null;
  const d = (await r.json()) as { segments?: { speaker?: string; text?: string }[] };
  const segs = (d.segments ?? []).filter((s) => s.text?.trim());
  if (segs.length < 2) return null;

  // the agent always speaks first (greeting), so the first voice is Sia
  const siaVoice = segs[0].speaker;
  const out: TranscriptLine[] = [];
  const voices = new Set<string>();
  for (const s of segs) {
    voices.add(s.speaker ?? "");
    const speaker: TranscriptLine["speaker"] = s.speaker === siaVoice ? "sia" : "contact";
    const text = s.text!.trim();
    const last = out[out.length - 1];
    if (last && last.speaker === speaker) last.text += " " + text;
    else out.push({ speaker, text });
  }
  return voices.size >= 2 ? out : null;
}
