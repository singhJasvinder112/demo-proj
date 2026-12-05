import { execTool } from "@/server/sia-tools";
import { llmEnabled } from "@/server/llm";
import { forbidden, jsonBody, sameOrigin } from "@/server/guard";

// Runs a tool the voice model asked for (the browser relays it here).

export async function POST(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  if (!llmEnabled()) return Response.json({ error: "AI key not set" }, { status: 503 });
  const body = await jsonBody(req);
  const name = typeof body?.name === "string" ? body.name : "";
  const args = body?.args && typeof body.args === "object" && !Array.isArray(body.args) ? (body.args as Record<string, unknown>) : {};
  if (!name) return Response.json({ error: "bad request" }, { status: 400 });
  const actions: string[] = [];
  try {
    const result = await execTool(name, args, actions);
    return Response.json({ result, actions });
  } catch (e) {
    return Response.json({ result: `ERROR: ${e instanceof Error ? e.message : String(e)}`, actions });
  }
}
