import { engine } from "@/server/engine";
import { forbidden, jsonBody, sameOrigin } from "@/server/guard";
import { llmEnabled, runWithTools } from "@/server/llm";
import { execTool, textPrompt, TOOLS } from "@/server/sia-tools";

// "Ask Sia" (typed). The model sees an overview, can look up full detail on any
// person (get_person / search) and can act through tools. Shared with the voice call.
// Without OPENAI_API_KEY the client uses the built-in local engine.

export async function GET(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  return Response.json({ llm: llmEnabled() });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  if (!llmEnabled()) return new Response(null, { status: 204 });
  const body = await jsonBody(req, 200_000);
  const question = typeof body?.question === "string" ? body.question.trim().slice(0, 2000) : "";
  if (!question) return Response.json({ error: "question required" }, { status: 400 });
  // only plain user/assistant turns from the client; it must never be able to inject system/tool messages
  const history = (Array.isArray(body?.history) ? body.history : [])
    .filter((h): h is { role: "user" | "assistant"; content: string } => !!h && typeof h === "object" && (h.role === "user" || h.role === "assistant") && typeof h.content === "string")
    .map((h) => ({ role: h.role, content: h.content.slice(0, 4000) }));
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
