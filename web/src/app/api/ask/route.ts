import { engine } from "@/server/engine";
import { llmEnabled, runWithTools } from "@/server/llm";
import { execTool, textPrompt, TOOLS } from "@/server/sia-tools";

// "Ask Sia" (typed). The model sees an overview, can look up full detail on any
// person (get_person / search) and can act through tools. Shared with the voice call.
// Without OPENAI_API_KEY the client uses the built-in local engine.

export async function GET() {
  return Response.json({ llm: llmEnabled() });
}

export async function POST(req: Request) {
  if (!llmEnabled()) return new Response(null, { status: 204 });
  const { question, history } = (await req.json()) as { question: string; history: { role: "user" | "assistant"; content: string }[] };
  const actions: string[] = [];
  const text = await runWithTools(
    [
      { role: "system", content: textPrompt(engine().snapshot()) },
      ...history.slice(-8).map((h) => ({ role: h.role, content: h.content }) as const),
      { role: "user", content: question },
    ],
    TOOLS,
    (name, args) => execTool(name, args, actions),
    { maxRounds: 6 },
  );
  if (!text) return actions.length ? Response.json({ answer: `Done:\n${actions.map((x) => `- ${x}`).join("\n")}`, actions }) : new Response(null, { status: 204 });
  return Response.json({ answer: text, actions });
}
