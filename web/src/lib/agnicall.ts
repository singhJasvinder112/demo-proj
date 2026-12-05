"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceLine, VoiceState } from "./voice";

/**
 * A live voice call with Sia through Agni (web call). The server creates the call and gives a
 * LiveKit room; the browser joins it with the mic. Agni only publishes the transcript after hang-up,
 * so captions are filled in from it when the call ends (live captions too, if the room provides them).
 */
export function useAgniCall(handlers: { onLine: (l: VoiceLine) => void; onEnded?: (lines: { speaker: "sia" | "contact"; text: string }[], replaceIds: string[]) => void }) {
  const [state, setState] = useState<VoiceState>("idle");
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const room = useRef<import("livekit-client").Room | null>(null);
  const session = useRef("");
  const gotLive = useRef(false);
  const liveIds = useRef<string[]>([]); // live caption lines of this call (raw speech-to-text), replaced at the end
  const attempt = useRef(0);
  const starting = useRef(false);
  const h = useRef(handlers);
  useEffect(() => {
    h.current = handlers;
  });

  const finish = useCallback(async () => {
    const sid = session.current;
    session.current = "";
    if (!sid) return;
    // the transcript lands a little after hang-up
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 4000));
      const lines = await fetch(`/api/voice/agni?session=${sid}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => (d.lines ?? []) as { speaker: "sia" | "contact"; text: string }[])
        .catch(() => []);
      if (lines.length) {
        // Agni's final transcript is the clean one: it replaces the rough live captions
        h.current.onEnded?.(lines, liveIds.current);
        liveIds.current = [];
        return;
      }
    }
  }, []);

  const stop = useCallback(() => {
    attempt.current++;
    starting.current = false;
    const r = room.current;
    room.current = null;
    r?.disconnect();
    document.querySelectorAll("audio[data-agni]").forEach((a) => a.remove());
    setState("idle");
    setMuted(false);
    void finish();
  }, [finish]);

  const start = useCallback(async () => {
    if (room.current || starting.current) return;
    starting.current = true;
    const me = ++attempt.current;
    setError("");
    setState("connecting");
    gotLive.current = false;
    liveIds.current = [];
    try {
      const res = await fetch("/api/voice/agni", { method: "POST" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Couldn't start the call");
      session.current = d.sessionId;
      if (attempt.current !== me) return void finish(); // cancelled before joining
      const { Room, RoomEvent, Track } = await import("livekit-client");
      const r = new Room({ adaptiveStream: true });
      room.current = r;
      r.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind !== Track.Kind.Audio) return;
        const el = track.attach() as HTMLAudioElement;
        el.dataset.agni = "1";
        el.style.display = "none";
        document.body.appendChild(el);
      });
      r.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (!room.current) return;
        setState(speakers.some((s) => !s.isLocal) ? "speaking" : "listening");
      });
      r.on(RoomEvent.TranscriptionReceived, (segments, participant) => {
        for (const s of segments) {
          if (!s.final || !s.text.trim()) continue;
          gotLive.current = true;
          if (!liveIds.current.includes(`agni_${s.id}`)) liveIds.current.push(`agni_${s.id}`);
          h.current.onLine({ id: `agni_${s.id}`, role: participant?.isLocal ? "user" : "sia", text: s.text.trim() });
        }
      });
      r.on(RoomEvent.Disconnected, () => {
        if (room.current) stop();
      });
      await r.connect(d.url, d.token);
      if (attempt.current !== me) {
        r.disconnect();
        return;
      }
      await r.localParticipant.setMicrophoneEnabled(true);
      setState("listening");
      starting.current = false;
    } catch (e) {
      room.current?.disconnect();
      room.current = null;
      session.current = "";
      starting.current = false;
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  }, [stop, finish]);

  const toggleMute = useCallback(() => {
    const r = room.current;
    if (!r) return;
    const next = !muted;
    void r.localParticipant.setMicrophoneEnabled(!next);
    setMuted(next);
  }, [muted]);

  useEffect(() => () => void room.current?.disconnect(), []);

  return { state, error, muted, start, stop, toggleMute, live: state !== "idle" && state !== "error" };
}
