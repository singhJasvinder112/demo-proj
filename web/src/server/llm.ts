// The model behind Sia's replies and "Ask Sia": OpenAI Chat Completions.
// Set OPENAI_API_KEY (and optionally OPENAI_MODEL). Without a key, callers fall
// back to templates / the local Q&A engine.

export type ChatMsg = { role: "system" | "user" | "assistant"; content: string };

export const llmModel = () => (process.env.OPENAI_MODEL ?? "").trim() || "gpt-4o-mini";
export const llmEnabled = () => Boolean((process.env.OPENAI_API_KEY ?? "").trim());

/** Returns the model's text, or null on any failure (callers fall back). */
export async function complete(messages: ChatMsg[], opts: { maxTokens?: number; temperature?: number } = {}): Promise<string | null> {
  const key = (process.env.OPENAI_API_KEY ?? "").trim();
  if (!key) return null;
  const base = ((process.env.OPENAI_BASE_URL ?? "").trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  try {
    const r = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: llmModel(), messages, max_tokens: opts.maxTokens ?? 800, temperature: opts.temperature ?? 0.4 }),
      cache: "no-store",
      signal: AbortSignal.timeout(45_000),
    });
    if (!r.ok) {
      console.error(`[sia] OpenAI ${r.status}: ${(await r.text()).slice(0, 300)}`);
      return null;
    }
    const d = (await r.json()) as { choices?: { message?: { content?: string } }[] };
    return d.choices?.[0]?.message?.content?.trim() || null;
  } catch (e) {
    console.error("[sia] OpenAI request failed", e);
    return null;
  }
}
