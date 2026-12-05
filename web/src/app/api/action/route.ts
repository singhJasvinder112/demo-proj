import { engine } from "@/server/engine";
import { forbidden, jsonBody, sameOrigin } from "@/server/guard";

const ALLOWED = new Set([
  "reset", "toggleSia", "updateSettings", "setAutonomy", "addContact", "updateContact", "markRead", "openChat", "deleteContact", "toggleTakeover",
  "sendOwnerMessage", "answerApproval", "addTask", "setTaskStatus", "deleteTask", "startJob", "simulateIncoming", "resyncCall", "saveChat", "deleteChat",
]);

export async function POST(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  const body = await jsonBody(req);
  const name = typeof body?.name === "string" ? body.name : "";
  if (!ALLOWED.has(name)) return Response.json({ error: "unknown action" }, { status: 400 });
  try {
    engine().dispatch(name, Array.isArray(body?.args) ? (body.args as unknown[]) : []);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
