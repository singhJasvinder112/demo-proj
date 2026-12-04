import Anthropic from "@anthropic-ai/sdk";

// Optional real-LLM mode for "Ask Sia". Without ANTHROPIC_API_KEY the client
// falls back to the built-in local answer engine (works fully offline).

export async function GET() {
  return Response.json({ llm: Boolean(process.env.ANTHROPIC_API_KEY) });
}

const SYSTEM = `You are Sia, the AI secretary of Jasvinder Singh (founder, Ravan AI, Delhi).
You answer the owner's questions about his WhatsApp chats, phone calls, meetings, tasks and pending approvals,
using ONLY the JSON snapshot provided. Reply in the same language mix the owner uses (Hinglish is fine).
Be concise: a one-line answer first, then short bullets. Use **bold** for names and times.
Never invent facts that aren't in the snapshot; if something isn't there, say so.`;

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return new Response(null, { status: 204 });
  const { question, snapshot, history } = (await req.json()) as {
    question: string;
    snapshot: unknown;
    history: { role: "user" | "assistant"; content: string }[];
  };

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: SYSTEM }],
      messages: [
        ...history.slice(-6),
        { role: "user", content: `Snapshot (now: ${new Date().toString()}):\n${JSON.stringify(snapshot)}\n\nQuestion: ${question}` },
      ],
    });
    if (response.stop_reason === "refusal") return new Response(null, { status: 204 });
    const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    return Response.json({ answer: text });
  } catch (error) {
    if (error instanceof Anthropic.APIError) console.error(`Claude API error ${error.status}:`, error.message);
    else console.error(error);
    return new Response(null, { status: 204 }); // client falls back to local engine
  }
}
