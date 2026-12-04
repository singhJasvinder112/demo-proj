// The model behind Sia's replies and "Ask Sia": OpenAI Chat Completions.
// Set OPENAI_API_KEY (and optionally OPENAI_MODEL). Without a key, callers fall
// back to templates / the local Q&A engine.

export type ChatMsg =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type ToolDef = { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };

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

/**
 * Runs a tool-calling loop: the model may call tools (run by `exec`) several
 * times, then answers in text. Returns the final text, or null on failure.
 */
export async function runWithTools(
  messages: ChatMsg[],
  tools: ToolDef[],
  exec: (name: string, args: Record<string, unknown>) => Promise<string>,
  opts: { maxTokens?: number; maxRounds?: number } = {},
): Promise<string | null> {
  const key = (process.env.OPENAI_API_KEY ?? "").trim();
  if (!key) return null;
  const base = ((process.env.OPENAI_BASE_URL ?? "").trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  const convo = [...messages];
  for (let round = 0; round < (opts.maxRounds ?? 5); round++) {
    let d: { choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[] };
    try {
      const r = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: llmModel(), messages: convo, tools, tool_choice: "auto", max_tokens: opts.maxTokens ?? 1200, temperature: 0.2 }),
        cache: "no-store",
        signal: AbortSignal.timeout(60_000),
      });
      if (!r.ok) {
        console.error(`[sia] OpenAI ${r.status}: ${(await r.text()).slice(0, 300)}`);
        return null;
      }
      d = await r.json();
    } catch (e) {
      console.error("[sia] OpenAI request failed", e);
      return null;
    }
    const msg = d.choices?.[0]?.message;
    if (!msg) return null;
    if (!msg.tool_calls?.length) return msg.content?.trim() || null;
    convo.push({ role: "assistant", content: msg.content ?? null, tool_calls: msg.tool_calls });
    for (const tc of msg.tool_calls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(tc.function.arguments || "{}");
      } catch {
        convo.push({ role: "tool", tool_call_id: tc.id, content: "ERROR: arguments were not valid JSON" });
        continue;
      }
      let out: string;
      try {
        out = await exec(tc.function.name, args);
      } catch (e) {
        out = `ERROR: ${e instanceof Error ? e.message : String(e)}`;
      }
      convo.push({ role: "tool", tool_call_id: tc.id, content: out });
    }
  }
  return null;
}
