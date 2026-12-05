"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceState = "idle" | "connecting" | "listening" | "thinking" | "speaking" | "error";
export interface VoiceLine {
  id: string;
  role: "user" | "sia";
  text: string;
}

const WRITES = new Set(["send_whatsapp", "start_job", "add_task", "answer_approval", "book_meeting"]);

type Ev = Record<string, unknown> & { type?: string };

/**
 * A live voice call with Sia over WebRTC (OpenAI Realtime).
 * The server gives a short-lived key that already carries Sia's instructions and
 * tools; tool calls the model makes are relayed to /api/voice/tool.
 */
export function useVoiceCall(handlers: { onLine: (l: VoiceLine) => void; onAction?: (a: string) => void; confirm?: (summary: string) => Promise<boolean> }) {
  const [state, setState] = useState<VoiceState>("idle");
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [working, setWorking] = useState("");
  const pc = useRef<RTCPeerConnection | null>(null);
  const dc = useRef<RTCDataChannel | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const h = useRef(handlers);
  useEffect(() => {
    h.current = handlers;
  });
  const order = useRef<string[]>([]);
  const attempt = useRef(0); // bumps on every start/stop so a stale start can tell it was cancelled
  const starting = useRef(false);

  const stop = useCallback(() => {
    attempt.current++;
    starting.current = false;
    dc.current?.close();
    pc.current?.close();
    mic.current?.getTracks().forEach((t) => t.stop());
    if (audio.current) {
      audio.current.srcObject = null;
      audio.current.remove();
    }
    dc.current = pc.current = mic.current = audio.current = null;
    setState("idle");
    setMuted(false);
    setWorking("");
  }, []);

  useEffect(() => stop, [stop]);

  const send = (e: Ev) => dc.current?.readyState === "open" && dc.current.send(JSON.stringify(e));

  const runTool = async (item: { call_id?: string; name?: string; arguments?: string }) => {
    setWorking(item.name ?? "");
    let output = "ERROR: tool failed";
    try {
      // Anything that sends, calls or changes data needs a tap on screen: a mishearing must never act on its own.
      if (WRITES.has(item.name ?? "")) {
        const a = JSON.parse(item.arguments || "{}") as Record<string, unknown>;
        const what = ({
          send_whatsapp: `WhatsApp to ${a.contact}: “${a.message}”`,
          start_job: `${a.kind} for ${a.contact}${a.note ? ` (${a.note})` : ""}`,
          add_task: `Add task: ${a.title}`,
          book_meeting: `Calendar: meeting with ${a.contact} at ${a.start} IST${a.replace_existing ? " (replaces the earlier one)" : ""}${a.location ? `, ${a.location}` : ""}`,
          answer_approval: `Answer a pending decision (${a.option_id ?? a.custom_text ?? ""})`,
        } as Record<string, string>)[item.name ?? ""] ?? String(item.name);
        const ok = h.current.confirm ? await h.current.confirm(what) : false;
        if (!ok) {
          setWorking("");
          send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: item.call_id, output: "The owner did NOT confirm this on screen, so nothing was done. Tell him it was not sent/changed and ask what he wants." } });
          send({ type: "response.create" });
          return;
        }
      }
      const r = await fetch("/api/voice/tool", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: item.name, args: JSON.parse(item.arguments || "{}") }),
      });
      const d = (await r.json()) as { result?: string; actions?: string[]; error?: string };
      output = d.result ?? d.error ?? output;
      d.actions?.forEach((a) => h.current.onAction?.(a));
    } catch (e) {
      output = `ERROR: ${e instanceof Error ? e.message : String(e)}`;
    }
    setWorking("");
    send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: item.call_id, output } });
    send({ type: "response.create" });
  };

  const onEvent = (ev: Ev) => {
    const t = ev.type ?? "";
    if (t === "input_audio_buffer.speech_started") setState("listening");
    else if (t === "input_audio_buffer.speech_stopped") setState("thinking");
    else if (t === "response.created") setState("thinking");
    else if (t === "output_audio_buffer.started" || t === "response.output_audio.delta" || t === "response.audio.delta") setState("speaking");
    else if (t === "response.done" || t === "output_audio_buffer.stopped") setState((s) => (s === "idle" || s === "error" ? s : "listening"));
    else if (t === "conversation.item.added" || t === "conversation.item.created") {
      const item = ev.item as { id?: string; type?: string; role?: string } | undefined;
      if (item?.id && item.type === "message" && (item.role === "user" || item.role === "assistant") && !order.current.includes(item.id)) {
        order.current.push(item.id);
        h.current.onLine({ id: item.id, role: item.role === "user" ? "user" : "sia", text: "" }); // placeholder keeps the order right
      }
    } else if (t === "conversation.item.input_audio_transcription.completed") {
      h.current.onLine({ id: String(ev.item_id), role: "user", text: String(ev.transcript ?? "").trim() });
    } else if (t === "response.output_audio_transcript.done" || t === "response.audio_transcript.done") {
      h.current.onLine({ id: String(ev.item_id), role: "sia", text: String(ev.transcript ?? "").trim() });
    } else if (t === "response.output_item.done") {
      const item = ev.item as { type?: string; call_id?: string; name?: string; arguments?: string } | undefined;
      if (item?.type === "function_call") void runTool(item);
    } else if (t === "error") {
      const msg = (ev.error as { message?: string } | undefined)?.message ?? "voice error";
      console.error("[voice]", msg);
      setError(msg);
    }
  };

  const start = useCallback(async () => {
    if (pc.current || starting.current) return;
    starting.current = true;
    const me = ++attempt.current;
    setError("");
    setState("connecting");
    order.current = [];
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (attempt.current !== me) {
        media.getTracks().forEach((t) => t.stop()); // cancelled while asking for the mic
        return;
      }
      mic.current = media;
      const s = await fetch("/api/voice/session", { method: "POST" });
      const sd = (await s.json()) as { key?: string; error?: string };
      if (attempt.current !== me) return stop();
      if (!s.ok || !sd.key) throw new Error(sd.error ?? "could not start the call");

      const conn = new RTCPeerConnection();
      pc.current = conn;
      const el = document.createElement("audio");
      el.autoplay = true;
      document.body.appendChild(el);
      audio.current = el;
      conn.ontrack = (e) => (el.srcObject = e.streams[0]);
      media.getTracks().forEach((tr) => conn.addTrack(tr, media));
      const ch = conn.createDataChannel("oai-events");
      dc.current = ch;
      ch.onmessage = (m) => {
        try {
          onEvent(JSON.parse(m.data));
        } catch {}
      };
      ch.onopen = () => {
        setState("listening");
        // Sia greets first so it's clear the call is live
        send({ type: "response.create", response: { instructions: "Greet him in one short Hinglish sentence and ask how you can help." } });
      };
      conn.onconnectionstatechange = () => {
        if (conn.connectionState === "failed" || conn.connectionState === "disconnected") {
          setError("Call disconnected");
          stop();
        }
      };
      const offer = await conn.createOffer();
      await conn.setLocalDescription(offer);
      const r = await fetch("https://api.openai.com/v1/realtime/calls", {
        method: "POST",
        headers: { Authorization: `Bearer ${sd.key}`, "Content-Type": "application/sdp" },
        body: offer.sdp,
      });
      if (!r.ok) throw new Error(`voice connection failed (${r.status})`);
      if (attempt.current !== me) return stop();
      await conn.setRemoteDescription({ type: "answer", sdp: await r.text() });
      starting.current = false;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/Permission|NotAllowed/i.test(msg) ? "Microphone permission is blocked. Allow the mic for this site and try again." : msg);
      stop();
      setState("error");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop]);

  const toggleMute = () => {
    const next = !muted;
    mic.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  };

  return { state, error, muted, working, start, stop, toggleMute, live: state !== "idle" && state !== "error" };
}
