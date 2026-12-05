import { engine } from "@/server/engine";

const ALLOWED = new Set([
  "reset", "toggleSia", "updateSettings", "setAutonomy", "addContact", "updateContact", "markRead", "openChat", "deleteContact", "toggleTakeover",
  "sendOwnerMessage", "answerApproval", "addTask", "setTaskStatus", "deleteTask", "startJob", "simulateIncoming", "resyncCall", "saveChat", "deleteChat",
]);

export async function POST(req: Request) {
  // local single-user app: only accept same-origin browser calls
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return Response.json({ error: "forbidden" }, { status: 403 });
  const { name, args } = (await req.json()) as { name: string; args?: unknown[] };
  if (!ALLOWED.has(name)) return Response.json({ error: "unknown action" }, { status: 400 });
  try {
    engine().dispatch(name, Array.isArray(args) ? args : []);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
