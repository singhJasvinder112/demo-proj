import { connection } from "next/server";
import { agniConfig } from "@/server/config";
import * as agni from "@/server/agni";
import { engine } from "@/server/engine";
import { overview } from "@/server/sia-tools";
import { OWNER } from "@/lib/utils";

// Browser voice call through Agni (web_call). POST starts a call and returns the LiveKit room;
// GET ?session=… reads the call's transcript back once it has ended.

const sameOrigin = (req: Request) => {
  const o = req.headers.get("origin");
  return !o || new URL(o).host === req.headers.get("host");
};

export async function POST(req: Request) {
  await connection();
  if (!sameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  const c = agniConfig();
  if (!c.key || !c.webAgentId) return Response.json({ error: "Agni web call isn't set up (AGNI_WEB_AGENT_ID)" }, { status: 503 });
  try {
    const now = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) + " IST";
    const room = await agni.createWebCall(
      { owner_name: OWNER.name, today: now, context: overview(engine().snapshot()).slice(0, 12_000) },
      { app: "sia", kind: "owner_web_call" },
    );
    return Response.json(room);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}

export async function GET(req: Request) {
  await connection();
  if (!sameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  const session = new URL(req.url).searchParams.get("session") ?? "";
  if (!/^[0-9a-f-]{20,}$/i.test(session)) return Response.json({ error: "bad session" }, { status: 400 });
  const lines = await agni.getTranscript(session).catch(() => []);
  return Response.json({ lines });
}
