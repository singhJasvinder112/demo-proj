"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { PhoneCall } from "lucide-react";
import { useSia } from "@/lib/store";
import type { Call } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar } from "./ui";

export function Waveform({ active = true, bars = 18, className }: { active?: boolean; bars?: number; className?: string }) {
  return (
    <div className={cn("flex h-6 items-end gap-[3px]", className)}>
      {Array.from({ length: bars }).map((_, i) => (
        <span
          key={i}
          className={cn("w-[3px] rounded-full bg-current", active && "wave-bar")}
          style={{ height: `${35 + ((i * 37) % 65)}%`, animationDelay: `${(i % 7) * 0.09}s`, opacity: active ? 1 : 0.35 }}
        />
      ))}
    </div>
  );
}

export function LiveTranscript({ call, full }: { call: Call; full?: boolean }) {
  const contact = useSia((s) => s.contacts.find((c) => c.id === call.contactId));
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!full) ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" });
  }, [call.transcript.length, full]);
  return (
    <div ref={ref} className={cn("scroll-thin space-y-2.5 pr-1", !full && "max-h-72 overflow-y-auto")}>
      {call.transcript.map((l, i) => (
        <div key={i} className={cn("flex animate-fade-up", l.speaker === "sia" ? "justify-end" : "justify-start")}>
          <div
            className={cn(
              "max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed",
              l.speaker === "sia" ? "rounded-br-md bg-brand-500 text-white" : "rounded-bl-md bg-cream-100 text-ink-800",
            )}
          >
            <p className={cn("mb-0.5 text-[10px] font-semibold uppercase tracking-wider", l.speaker === "sia" ? "text-brand-100" : "text-ink-500")}>
              {l.speaker === "sia" ? "Sia" : contact?.name.split(" ")[0]}
            </p>
            {l.text}
          </div>
        </div>
      ))}
      {call.status !== "completed" && call.status !== "no_answer" && (
        <div className="flex items-center gap-2 text-xs text-ink-500">
          <span className="flex gap-0.5">
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-400" />
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-400" />
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-400" />
          </span>
          {call.status === "queued" ? "Dialling…" : call.status === "ringing" ? "Ringing…" : "Listening…"}
        </div>
      )}
    </div>
  );
}

/** floating pill shown on every page while Sia is on a call */
export function LiveCallPill() {
  const call = useSia((s) => s.calls.find((c) => c.status === "queued" || c.status === "ringing" || c.status === "in_progress"));
  const contact = useSia((s) => s.contacts.find((c) => c.id === call?.contactId));
  if (!call || !contact) return null;
  return (
    <Link
      href={`/calls?id=${call.id}`}
      className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 animate-fade-up items-center gap-3 rounded-full bg-ink-950 py-2 pr-5 pl-2 text-white shadow-lift ring-1 ring-white/10 lg:left-[calc(50%+124px)]"
    >
      <div className="relative">
        <span className="absolute inset-0 rounded-full bg-brand-500 animate-pulse-ring" />
        <Avatar contact={contact} size={34} />
      </div>
      <div>
        <p className="text-[13px] font-semibold leading-tight">Sia is on a call with {contact.name.split(" ")[0]}</p>
        <p className="text-[11px] text-ink-400">{call.status === "queued" ? "Dialling…" : call.status === "ringing" ? "Ringing…" : call.live ? `Real call · ${Math.floor(call.durationSec / 60)}:${String(call.durationSec % 60).padStart(2, "0")}` : `${call.transcript.length} lines · tap to listen in`}</p>
      </div>
      <Waveform active={call.status === "in_progress"} bars={10} className="text-brand-400" />
      <PhoneCall size={15} className="text-brand-400" />
    </Link>
  );
}
