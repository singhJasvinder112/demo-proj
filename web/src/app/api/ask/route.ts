import { complete, llmEnabled } from "@/server/llm";

// Optional real-LLM mode for "Ask Sia" (OpenAI). Without OPENAI_API_KEY the
// client falls back to the built-in local answer engine (works offline).

export async function GET() {
  return Response.json({ llm: llmEnabled() });
}

const SYSTEM = `You are Sia, the AI secretary of Jasvinder Singh (founder, Ravan AI, Delhi).
You answer the owner's questions about his WhatsApp chats, phone calls, meetings, tasks and pending approvals,
using ONLY the JSON snapshot provided. Reply in the same language mix the owner uses (Hinglish is fine).
Be concise: a one-line answer first, then short bullets. Use **bold** for names and times.
Never invent facts that aren't in the snapshot; if something isn't there, say so.`;

export async function POST(req: Request) {
  if (!llmEnabled()) return new Response(null, { status: 204 });
  const { question, snapshot, history } = (await req.json()) as {
    question: string;
    snapshot: unknown;
    history: { role: "user" | "assistant"; content: string }[];
  };
  const text = await complete(
    [
      { role: "system", content: SYSTEM },
      ...history.slice(-6),
      { role: "user", content: `Snapshot (now: ${new Date().toString()}):\n${JSON.stringify(snapshot)}\n\nQuestion: ${question}` },
    ],
    { maxTokens: 1200, temperature: 0.2 },
  );
  if (!text) return new Response(null, { status: 204 }); // client falls back to local engine
  return Response.json({ answer: text });
}
