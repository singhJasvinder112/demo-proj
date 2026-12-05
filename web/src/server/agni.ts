import { agniConfig } from "./config";

// Agni (voice) client. Only two kinds of calls are made with the key:
//   POST /api/v1/calling/create-call   (places a call from Sia's agent)
//   GET  /api/v1/calling/...           (reads that call back)
//   PATCH /api/v1/agents/{id}             (ONLY the inbound agent's prompt, to keep free slots current)
// Nothing else here creates, edits or deletes agents, numbers or org settings.

async function req<T>(method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<T> {
  const c = agniConfig();
  const r = await fetch(c.base + path, {
    method,
    headers: { "X-Api-Key": c.key, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const text = await r.text();
  let json: unknown = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!r.ok) throw new Error(`Agni ${method} ${path.split("?")[0]} → ${r.status}: ${JSON.stringify(json).slice(0, 300)}`);
  return json as T;
}

export interface CallVars {
  owner_name: string;
  contact_name: string;
  today: string;
  purpose: "schedule_meeting" | "follow_up" | "reminder" | "message";
  goal: string;
  context: string;
  proposed_slots: string;
}

export async function createCall(to: string, vars: CallVars, metadata: Record<string, string>): Promise<string> {
  const c = agniConfig();
  const res = await req<{ data?: { session_id?: string; sessionId?: string; id?: string } }>("POST", "/api/v1/calling/create-call", {
    type: "outbound_call",
    agent_id: c.agentId,
    from_phone_number: c.from,
    to_phone_number: to,
    metadata,
    prompt_dynamic_variables: vars,
  });
  const id = res.data?.session_id ?? res.data?.sessionId ?? res.data?.id;
  if (!id) throw new Error(`Agni create-call returned no session id: ${JSON.stringify(res).slice(0, 200)}`);
  return id;
}

/** Starts a browser call with Sia's owner-assistant agent. The browser joins the returned LiveKit room. */
export async function createWebCall(vars: Record<string, string>, metadata: Record<string, string>): Promise<{ sessionId: string; token: string; url: string }> {
  const c = agniConfig();
  if (!c.webAgentId) throw new Error("AGNI_WEB_AGENT_ID not set");
  const res = await req<Record<string, unknown>>("POST", "/api/v1/calling/create-call", {
    type: "web_call",
    agent_id: c.webAgentId,
    metadata,
    prompt_dynamic_variables: vars,
  });
  const d = ((res.data as Record<string, unknown> | undefined) ?? res) as Record<string, unknown>;
  const sessionId = String(d.session_id ?? d.sessionId ?? "");
  const token = String(d.access_token ?? d.accessToken ?? "");
  const url = String(d.url ?? "");
  if (!sessionId || !token || !url) throw new Error(`Agni web call returned no room: ${JSON.stringify(res).slice(0, 200)}`);
  return { sessionId, token, url };
}

/** Which agent handled a session (to check it is one of ours before reading it back). */
export async function sessionAgentId(id: string): Promise<string> {
  const res = await req<{ data?: Obj }>("GET", `/api/v1/calling/call-sessions/${encodeURIComponent(id)}`);
  const s = (res.data ?? {}) as Obj;
  return String(pick(s, "agentId", "agent_id") ?? "");
}

export interface SessionView {
  status: string; // queued | ringing | in_progress | completed | no_answer | failed | …
  durationSec: number;
  summary: string;
  recordingUrl: string;
  analysis: Record<string, unknown> | null;
  disconnectReason: string;
  error: string;
}

type Obj = Record<string, unknown>;
const pick = (o: Obj, ...keys: string[]) => {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
};

export async function getSession(id: string): Promise<SessionView> {
  const res = await req<{ data?: Obj }>("GET", `/api/v1/calling/call-sessions/${encodeURIComponent(id)}`);
  let s = (res.data ?? {}) as Obj;
  if (s.callSession && typeof s.callSession === "object") s = s.callSession as Obj;
  if (s.call_session && typeof s.call_session === "object") s = s.call_session as Obj;
  const analysis = pick(s, "postCallAnalysisResult", "post_call_analysis_result");
  return {
    status: String(pick(s, "status") ?? "queued").toLowerCase(),
    durationSec: Number(pick(s, "durationSec", "duration_sec") ?? 0),
    summary: String(pick(s, "summary") ?? ""),
    recordingUrl: String(pick(s, "recordingUrl", "recording_url") ?? ""),
    analysis: analysis && typeof analysis === "object" ? (analysis as Obj) : null,
    disconnectReason: String(pick(s, "disconnectReason", "disconnect_reason") ?? ""),
    error: String(pick(s, "errorMessage", "error_message") ?? ""),
  };
}

export async function getTranscript(id: string): Promise<{ speaker: "sia" | "contact"; text: string }[]> {
  const res = await req<{ data?: Obj | Obj[] }>("GET", `/api/v1/calling/transcriptions/${encodeURIComponent(id)}`);
  const d = res.data;
  const list = (Array.isArray(d) ? d : ((d?.transcriptions ?? d?.items ?? []) as Obj[])) as Obj[];
  const out: { speaker: "sia" | "contact"; text: string }[] = [];
  for (const e of list) {
    const m = (e.message && typeof e.message === "object" ? e.message : e) as Obj;
    const role = String(pick(m, "role", "speaker", "participant") ?? "").toLowerCase();
    // "content" is Agni's refined transcript (English, per the agent's transcription setting); "live_content" is the raw speech-to-text, which is often in another script
    const text = String(pick(m, "content", "live_content", "text", "message", "transcript") ?? "").trim();
    if (!text) continue;
    out.push({ speaker: /assistant|agent|bot|ai/.test(role) ? "sia" : "contact", text });
  }
  return out;
}

/** Updates the prompt of Sia's own inbound agent (never any other agent). */
export async function updateAgentPrompt(agentId: string, prompt: string): Promise<void> {
  const c = agniConfig();
  if (!agentId || agentId !== c.inboundAgentId || agentId === c.agentId) throw new Error("refusing to edit an agent that isn't Sia's inbound agent");
  await req("PATCH", `/api/v1/agents/${encodeURIComponent(agentId)}`, { prompt });
}

export interface SessionSummary {
  id: string;
  agentId: string;
  callerNumber: string;
  channel: string;
  status: string;
  createdAt: string;
}

export async function listSessions(): Promise<SessionSummary[]> {
  const res = await req<{ data?: { callSessions?: Obj[] } }>("GET", "/api/v1/calling/call-sessions?page=1&limit=20");
  return (res.data?.callSessions ?? []).map((s) => ({
    id: String(pick(s, "id") ?? ""),
    agentId: String(pick(s, "agentId", "agent_id") ?? ""),
    callerNumber: String(pick(s, "callerNumber", "caller_number") ?? ""),
    channel: String(pick(s, "channel") ?? ""),
    status: String(pick(s, "status") ?? ""),
    createdAt: String(pick(s, "createdAt", "created_at") ?? ""),
  }));
}
