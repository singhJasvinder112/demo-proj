import { execTool } from "@/server/sia-tools";
import { llmEnabled } from "@/server/llm";

// Runs a tool the voice model asked for (the browser relays it here).

export async function POST(req: Request) {
  const o = req.headers.get("origin");
  if (o && new URL(o).host !== req.headers.get("host")) return Response.json({ error: "forbidden" }, { status: 403 });
  if (!llmEnabled()) return Response.json({ error: "AI key not set" }, { status: 503 });
  const { name, args } = (await req.json()) as { name: string; args?: Record<string, unknown> };
  const actions: string[] = [];
  try {
    const result = await execTool(name, args ?? {}, actions);
    return Response.json({ result, actions });
  } catch (e) {
    return Response.json({ result: `ERROR: ${e instanceof Error ? e.message : String(e)}`, actions });
  }
}
