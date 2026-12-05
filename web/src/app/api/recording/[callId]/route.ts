import { agniConfig } from "@/server/config";
import { engine } from "@/server/engine";
import { forbidden, sameOrigin } from "@/server/guard";

// A real call's recording. Agni hands out a short-lived signed link (needs the
// API key, which the browser must not see), so the server asks for a fresh
// link each time and redirects the audio player to it.
export async function GET(req: Request, { params }: { params: Promise<{ callId: string }> }) {
  if (!sameOrigin(req)) return forbidden();
  const { callId } = await params;
  const call = engine().snapshot().calls.find((c) => c.id === callId);
  if (!call?.live || !call.sessionId) return new Response("not found", { status: 404 });
  const c = agniConfig();
  const r = await fetch(`${c.base}/api/v1/calling/sessions/${encodeURIComponent(call.sessionId)}/recording`, {
    headers: { "X-Api-Key": c.key },
    cache: "no-store",
  });
  const d = (await r.json().catch(() => ({}))) as { recording_url?: string; data?: { recording_url?: string } };
  const url = d.recording_url ?? d.data?.recording_url;
  if (!r.ok || !url || !/^https:\/\//.test(url)) return new Response("recording not available yet", { status: 404 });
  return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
}
